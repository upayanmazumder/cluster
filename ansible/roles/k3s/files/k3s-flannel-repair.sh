#!/usr/bin/env bash
# Managed by ansible/roles/k3s. Restarts k3s when its flannel VXLAN device is missing.
#
# Why: flannel's VXLAN device (flannel.1) uses tailscale0 as its lower device. When tailscaled
# restarts, the kernel deletes tailscale0, and with it flannel.1. Flannel then logs "external
# interface not found" forever and does not create the device again until k3s restarts. On vps this
# started on 2026-12-14 and lasted 10 days. One node does not need the device. With a second node,
# pod traffic between the nodes stops.
#
# Safety rules, in this order:
#   1. Never start k3s. Act only when the unit is active, and use `try-restart`.
#   2. Act only when flannel is in use on this node (/run/flannel/subnet.env exists).
#   3. Do nothing while k3s is young (boot, or a restart in progress): START_GRACE_SEC.
#   4. Act only when the flannel interface is up with an IPv4 address, and flannel.1 is still
#      missing after SETTLE_SEC.
#   5. At most one restart per MIN_INTERVAL_SEC, and at most MAX_PER_DAY in 24 hours. Over a limit,
#      log the reason and exit 1, so that the unit shows as failed.
#   6. On a server, take an etcd snapshot first. If the snapshot fails, do not restart.
# A healthy run prints nothing. Every decision to act or to refuse is logged to the journal.
set -euo pipefail

unit=${K3S_UNIT:-k3s}
iface=${FLANNEL_IFACE:-tailscale0}
vxlan=${VXLAN_DEVICE:-flannel.1}
grace=${START_GRACE_SEC:-300}
iface_wait=${IFACE_WAIT_SEC:-120}
settle=${SETTLE_SEC:-30}
restart_wait=${RESTART_WAIT_SEC:-180}
min_interval=${MIN_INTERVAL_SEC:-1800}
max_per_day=${MAX_PER_DAY:-3}
snapshot=${ETCD_SNAPSHOT:-true}
state_dir=${STATE_DIRECTORY:-/var/lib/k3s-flannel-repair}
subnet_env=${FLANNEL_SUBNET_ENV:-/run/flannel/subnet.env}
history_file="$state_dir/restarts"

log() { printf 'k3s-flannel-repair: %s\n' "$*"; }

vxlan_present() { ip link show dev "$vxlan" >/dev/null 2>&1; }

iface_up() {
  ip -o link show dev "$iface" 2>/dev/null | grep -q '[<,]UP[,>]' &&
    ip -4 -o addr show dev "$iface" 2>/dev/null | grep -q ' inet '
}

if ! systemctl is-active --quiet "$unit"; then
  exit 0
fi
if [ ! -e "$subnet_env" ]; then
  exit 0
fi
if vxlan_present; then
  exit 0
fi

# Both values count from boot, so the age does not depend on the wall clock. /proc/uptime also
# counts time in suspend. That only makes the age larger, and these hosts do not suspend.
enter_us=$(systemctl show -P ActiveEnterTimestampMonotonic "$unit")
read -r now_s _ </proc/uptime
age=$(( ${now_s%.*} - enter_us / 1000000 ))
if [ "$age" -lt "$grace" ]; then
  log "$vxlan is missing, but $unit became active ${age}s ago (grace ${grace}s). No action."
  exit 0
fi

waited=0
until iface_up; do
  if [ "$waited" -ge "$iface_wait" ]; then
    log "$vxlan is missing and $iface is not up after ${iface_wait}s. $unit keeps running. No action."
    exit 0
  fi
  sleep 5
  waited=$((waited + 5))
done

sleep "$settle"
if vxlan_present; then
  log "$vxlan came back without a restart."
  exit 0
fi
if ! iface_up; then
  log "$iface went down during the ${settle}s settle time. No action."
  exit 0
fi

mkdir -p "$state_dir"
touch "$history_file"
now=$(date +%s)
recent=0
last=0
kept=""
while read -r t; do
  case "$t" in '' | *[!0-9]*) continue ;; esac
  if [ $((now - t)) -lt 86400 ]; then
    recent=$((recent + 1))
    kept="$kept$t"$'\n'
  fi
  if [ "$t" -gt "$last" ]; then
    last=$t
  fi
done <"$history_file"
printf '%s' "$kept" >"$history_file"

if [ "$last" -gt 0 ] && [ $((now - last)) -lt "$min_interval" ]; then
  log "$vxlan is missing while $iface is up, but the last restart was $((now - last))s ago (minimum ${min_interval}s). Not restarting. Check by hand."
  exit 1
fi
if [ "$recent" -ge "$max_per_day" ]; then
  log "$vxlan is missing while $iface is up, but $recent restarts ran in the last 24 h (maximum $max_per_day). Not restarting. Check by hand."
  exit 1
fi

if [ "$snapshot" = true ]; then
  log "$vxlan is missing while $iface is up. Taking an etcd snapshot before the restart."
  if ! k3s etcd-snapshot save --name pre-flannel-repair; then
    log "The etcd snapshot failed. Not restarting."
    exit 1
  fi
fi

printf '%s\n' "$now" >>"$history_file"
log "$vxlan is missing while $iface is up. Restarting $unit (restart $((recent + 1)) in 24 h)."
if ! systemctl try-restart "$unit"; then
  log "systemctl try-restart $unit failed. No further restart for ${min_interval}s. Check by hand with journalctl -u $unit."
  exit 1
fi

waited=0
while [ "$waited" -lt "$restart_wait" ]; do
  if vxlan_present; then
    log "$vxlan is back after the restart."
    exit 0
  fi
  sleep 5
  waited=$((waited + 5))
done
log "$vxlan is still missing ${restart_wait}s after the restart. No further restart for ${min_interval}s. Check by hand."
exit 1
