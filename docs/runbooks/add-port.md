# Runbook: add a new externally-reachable port

You can use this runbook **today**. The port registry that it depends on
(`inventory/ports.yaml`, `scripts/check-ports.py`, `docs/ports.md`) already exists (S1).

## Steps

1. **Check the registry** for collisions: [`../ports.md`](../ports.md) (human-readable) or
   [`../../inventory/ports.yaml`](../../inventory/ports.yaml) (source of truth).

2. **Check the live host listeners.** The registry can drift from the real state:
   ```bash
   ssh vps "ss -Hltnp; ss -Hlunp"
   kubectl get svc -A -o wide | grep -E 'NodePort|LoadBalancer'
   ```

3. **Check the firewall.** A Hetzner Cloud Firewall **does** exist now (S2), but it is deliberately
   **permissive**. It allows 22, 80, 443, 6443, 5432, 5433, udp/41641 and icmp from anywhere, and
   nothing else. So a new port is *not* automatically reachable from the internet, but no policy
   protects it either. Check `terraform/firewall.tf` in the `cluster` checkout
   (`cluster/terraform/firewall.tf`). Decide whether the new port needs a permanent rule or a
   break-glass rule. If you expose a port through `NodePort`, `LoadBalancer` or `hostPort` without
   a matching firewall rule, it will be reachable from inside the cluster and the tailnet, and
   blocked from the internet. That is usually what you want. State it explicitly in the
   `firewall_rule` field of the registry entry.

4. **Add an entry to `inventory/ports.yaml`** with every required field: `port`, `proto`,
   `service`, `k8s_service`, `namespace`, `owner`, `scope` (`internal`/`tailnet`/`public`),
   `status` (`live`/`target`/`remove`), `reason`, `firewall_rule`, `ingress`, `auth`, `temporary`,
   `expires`.

5. **Validate the registry:**
   ```bash
   python3 scripts/check-ports.py
   ```
   The check fails if your new entry duplicates an existing `(port, proto, scope)` pair with
   `status: live` or `target`. It also fails if a `NodePort` or `LoadBalancer` Service, or a
   `hostPort`, in `k8s/` has no matching registry entry at all. Fix any reported collision before
   you continue.

6. **Add the actual manifest** (Service, Ingress, or container `hostPort`) under `k8s/apps/<app>/`.
   Follow the conventions in [`../../AGENTS.md`](../../AGENTS.md).

7. **Update the table in [`../ports.md`](../ports.md) by hand** to match the new YAML entry. There
   is no generator script yet, so keep the two in sync by hand.

8. **Commit everything together:** the registry entry, the manifest, and `docs/ports.md`. Include
   a changelog entry per [`../../.claude/skills/changelog/SKILL.md`](../../.claude/skills/changelog/SKILL.md).
   Push to `main`.

## Related

- [`../ports.md`](../ports.md) / [`../../inventory/ports.yaml`](../../inventory/ports.yaml)
- [`../networking.md`](../networking.md): the firewall layers in front of this port
