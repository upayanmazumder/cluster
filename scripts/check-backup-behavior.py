#!/usr/bin/env python3
"""Run rendered backup/drill scripts and the registry publication tasks against disposable fixtures.

Usage: python3 scripts/check-backup-behavior.py
Requires a non-root Linux user, Docker access, Jinja2, restic, mikefarah yq v4, jq, sqlite3 and
ansible-core (`ansible-playbook`, run with a local connection against temporary paths only).
RESTIC_BIN and POSTGRES_IMAGE may select installed/cached versions. No Kubernetes/host access:
our narrow kubectl adapter translates fixture-only operations to real Docker exec/cp operations.
All data is synthetic. Containers, repositories, locks, workdirs and metrics are disposable.
"""
from __future__ import annotations

from contextlib import closing, contextmanager
import json
import os
from pathlib import Path
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time
import unittest
import uuid

import jinja2

ROOT = Path(__file__).resolve().parents[1]
IMAGE = os.environ.get(
    "POSTGRES_IMAGE",
    "index.docker.io/library/postgres:18.7-alpine@sha256:"
    "b6972e1115a4ff8eba5d7f7d19184926d1e16d7d1136ae1e1a7ebf286da0f015",
)
RESTIC_COMMAND = os.environ.get("RESTIC_BIN", "restic")
RESTIC = str(Path(shutil.which(RESTIC_COMMAND) or RESTIC_COMMAND).resolve())


def run(args: list[str], **kwargs: object) -> subprocess.CompletedProcess:
    return subprocess.run(args, check=True, text=True, capture_output=True, timeout=120, **kwargs)


def event(value: dict) -> None:
    with open(os.environ["FIXTURE_EVENTS"], "a", encoding="utf-8") as stream:
        stream.write(json.dumps(value) + "\n")


def kubectl_adapter(args: list[str]) -> int:
    """Only translate commands used by these scripts; reject any unexpected operation."""
    event({"kubectl": args})
    ns = "default"
    if "--" in args:
        separator = args.index("--")
        front, command = args[:separator], args[separator + 1:]
    else:
        front, command = args[:], []
    if "-n" in front:
        index = front.index("-n")
        ns = front[index + 1]
        del front[index:index + 2]
    op, *tail = front
    live = os.environ["FIXTURE_LIVE"]
    scratch = os.environ["FIXTURE_SCRATCH"]
    marker = Path(os.environ["FIXTURE_NAMESPACE"])
    if op == "get" and tail[0] == "pods" and ns == "gitorgasm":
        if not os.environ.get("FIXTURE_NO_RUNNING_POD"):
            print("pod/postgres-0")
        return 0
    if op == "get" and tail[0] == "pod":
        if ns == "gitorgasm":
            print(IMAGE)
            return 0
        if ns == "restore-test":
            return subprocess.run(["docker", "inspect", scratch], stdout=subprocess.DEVNULL,
                                  stderr=subprocess.DEVNULL, check=False).returncode
    if op == "get" and tail[0] == "namespace" and tail[1] == "restore-test":
        if marker.exists():
            print("Active")
            return 0
        return 1
    if op == "create" and tail[:2] == ["namespace", "restore-test"]:
        # Pass real namespace metadata through the script's pipeline, not success output.
        print(json.dumps({"kind": "Namespace", "metadata": {"name": "restore-test"}}))
        return 0
    if op == "apply" and tail == ["-f", "-"]:
        manifest = sys.stdin.read()
        if '"kind": "Namespace"' in manifest:
            marker.touch()
            return 0
        netpol = Path(os.environ["FIXTURE_NAMESPACE"] + ".netpol")
        if "kind: NetworkPolicy" in manifest:
            # Must select every Pod and allow no ingress and no egress.
            if ns != "restore-test" or "podSelector: {}" not in manifest \
                    or "- Ingress" not in manifest or "- Egress" not in manifest \
                    or "ingress:" in manifest or "egress:" in manifest:
                raise RuntimeError("unexpected fixture NetworkPolicy")
            if os.environ.get("FAIL_NETPOL"):
                return 43
            netpol.touch()
            return 0
        if ns != "restore-test" or "kind: Pod" not in manifest:
            raise RuntimeError("unexpected fixture manifest")
        if not netpol.exists():
            raise RuntimeError("scratch Pod created before the deny-all NetworkPolicy")
        run(["docker", "run", "--rm", "-d", "--name", scratch,
             "-e", "POSTGRES_PASSWORD=fixture", "-e", "POSTGRES_USER=drill", IMAGE])
        return 0
    if op == "delete" and tail[:2] == ["namespace", "restore-test"]:
        subprocess.run(["docker", "rm", "-f", scratch], stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL, check=False)
        marker.unlink(missing_ok=True)
        Path(os.environ["FIXTURE_NAMESPACE"] + ".netpol").unlink(missing_ok=True)
        return 0
    if op == "cp" and len(tail) == 2:
        source, dest = tail
        if source.startswith("gitorgasm/postgres-0:"):
            if os.environ.get("FAIL_GLOBALS_COPY") and source.endswith("backup-globals.sql"):
                return 42
            return subprocess.run(["docker", "cp", source.replace("gitorgasm/postgres-0:", live + ":"), dest],
                                  check=False).returncode
        if dest.startswith("restore-test/"):
            target = dest.split(":", 1)[1]
            return subprocess.run(["docker", "cp", source, scratch + ":" + target], check=False).returncode
    if op == "exec":
        if ns not in {"gitorgasm", "restore-test"}:
            raise RuntimeError("refusing non-fixture exec")
        if ns == "gitorgasm" and os.environ.get("FAIL_DUMP") and command[:2] == ["sh", "-c"]:
            return 42
        container = live if ns == "gitorgasm" else scratch
        return subprocess.run(["docker", "exec", container, *command], check=False).returncode
    raise RuntimeError(f"unsupported fixture kubectl command: {args}")


def restic_adapter(args: list[str]) -> int:
    # Make a real file unreadable only after target preparation; restic itself must report exit 3
    # and create its real partial snapshot. No fabricated restic outputs or exit statuses.
    if args[0] == "backup" and os.environ.get("UNREADABLE_AT_BACKUP"):
        Path(os.environ["UNREADABLE_AT_BACKUP"]).chmod(0)
    command = next(arg for arg in args if arg in {"backup", "tag", "restore", "snapshots"})
    blocked_directory = None
    if command == "tag" and os.environ.get("FAIL_TAG_WRITE"):
        blocked_directory = Path(os.environ["RESTIC_REPOSITORY"]) / "snapshots"
        blocked_directory.chmod(0o500)
    try:
        result = subprocess.run([os.environ["REAL_RESTIC"], *args], check=False)
    finally:
        if blocked_directory is not None:
            blocked_directory.chmod(0o700)
    event({"restic": command, "rc": result.returncode})
    return result.returncode


class BackupBehavior(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        if os.geteuid() == 0:
            raise RuntimeError("run as a non-root user: the real restic unreadable-file case requires it")
        for binary in ("docker", "jq", "yq", "sqlite3", RESTIC):
            if not shutil.which(binary):
                raise RuntimeError(f"required executable not found: {binary}")
        cls.live = "backup-smoke-live-" + uuid.uuid4().hex[:12]
        cls.addClassCleanup(lambda: subprocess.run(
            ["docker", "rm", "-f", cls.live], stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL, check=False))
        run(["docker", "run", "--rm", "-d", "--name", cls.live,
             "-e", "POSTGRES_PASSWORD=fixture", "-e", "POSTGRES_USER=fixture",
             "-e", "POSTGRES_DB=fixture", IMAGE])
        for _ in range(60):
            result = subprocess.run(["docker", "exec", cls.live, "pg_isready", "-h", "127.0.0.1", "-U", "fixture"],
                                    capture_output=True, check=False)
            if result.returncode == 0:
                break
            time.sleep(1)
        else:
            raise RuntimeError("fixture PostgreSQL failed to start")
        run(["docker", "exec", cls.live, "psql", "-U", "fixture", "-d", "fixture", "-c",
             "create table fixture_rows(id integer primary key, value text); "
             "insert into fixture_rows values (1,'synthetic'),(2,'backup smoke');"])

    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(prefix="backup-behavior-")
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name)
        self.bin = self.base / "bin"
        self.bin.mkdir()
        self.events_path = self.base / "events.jsonl"
        self.events_path.touch()
        self.staging = self.base / "staging"
        self.metric_dir = self.base / "metrics"
        self.metric_dir.mkdir()
        self.backup_metric = self.metric_dir / "vps_backup_class_A.prom"
        self.drill_metric = self.metric_dir / "vps_restore_test_class_A.prom"
        self.backup_metric.write_text('vps_backup_last_success_timestamp{class="A"} 11\n')
        self.drill_metric.write_text('vps_restore_test_last_success_timestamp{class="A"} 11\n')
        self.raw = self.base / "raw target with spaces"
        (self.raw / "global").mkdir(parents=True)
        (self.raw / "base" / "1").mkdir(parents=True)
        (self.raw / "PG_VERSION").write_text("16\n")
        (self.raw / "global" / "pg_control").write_bytes(b"synthetic raw control")
        (self.raw / "base" / "1" / "data").write_bytes(b"synthetic raw table")
        self.registry = self.base / "targets.yaml"
        self.targets = [
            {"namespace": "gitorgasm", "workload": "postgres", "engine": "postgres", "class": "A"},
            {"namespace": "vcap-staging", "workload": "raw", "engine": "file", "path": str(self.raw), "class": "A"},
        ]
        self.registry.write_text(json.dumps(self.targets))
        self.repo = self.base / "repository"
        self.env = dict(os.environ, RESTIC_REPOSITORY=str(self.repo), RESTIC_PASSWORD="synthetic-smoke-only",
                        RESTIC_CACHE_DIR=str(self.base / "cache"), REAL_RESTIC=RESTIC,
                        FIXTURE_EVENTS=str(self.events_path), FIXTURE_LIVE=self.live,
                        FIXTURE_SCRATCH="backup-smoke-scratch-" + uuid.uuid4().hex[:12],
                        FIXTURE_NAMESPACE=str(self.base / "namespace"), KUBECONFIG="/dev/null",
                        PATH=str(self.bin) + os.pathsep + os.environ["PATH"])
        self.addCleanup(lambda: subprocess.run(
            ["docker", "rm", "-f", self.env["FIXTURE_SCRATCH"]], stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL, check=False))
        for binary in ("kubectl", "restic"):
            wrapper = self.bin / binary
            wrapper.write_text(f"#!{sys.executable}\nimport runpy, sys\n"
                               f"sys.argv = [{str(Path(__file__).resolve())!r}, '--{binary}', *sys.argv[1:]]\n"
                               f"runpy.run_path({str(Path(__file__).resolve())!r}, run_name='__main__')\n")
            wrapper.chmod(0o755)
        (self.base / "locks").mkdir()
        self.render()
        self.restic("init")

    def render(self, repository: str | None = None, promotion_retry_lock: str = "5m") -> None:
        variables = {
            "backup_staging_dir": str(self.staging), "backup_targets_path": str(self.registry),
            "backup_node_exporter_textfile_dir": str(self.metric_dir),
            "backup_restic_repository": str(self.repo) if repository is None else repository,
            "backup_lock_dir": str(self.base / "locks"), "backup_restore_test_workdir": str(self.base / "scratch"),
            "backup_restic_promotion_retry_lock": promotion_retry_lock,
        }
        env = jinja2.Environment(undefined=jinja2.StrictUndefined)
        for name in ("vps-backup.sh", "vps-restore-test.sh"):
            source = (ROOT / "ansible/roles/backup/templates" / (name + ".j2")).read_text()
            (self.base / name).write_text(env.from_string(source).render(**variables))

    def restic(self, *args: str) -> subprocess.CompletedProcess:
        return run([RESTIC, *args], env=self.env)

    def script(self, name: str, success: bool, **extra: str) -> str:
        result = subprocess.run(["bash", str(self.base / name), "A"], env=dict(self.env, **extra),
                                text=True, capture_output=True, timeout=180)
        output = result.stdout + result.stderr
        if success:
            self.assertEqual(result.returncode, 0, output)
        else:
            self.assertNotEqual(result.returncode, 0, output)
        return output

    def events(self) -> list[dict]:
        return [json.loads(line) for line in self.events_path.read_text().splitlines()]

    def assert_unpublished(self) -> None:
        self.assertEqual(json.loads(self.restic("snapshots", "--json", "--tag", "class-A").stdout), [])
        self.assertEqual(self.backup_metric.read_text(), 'vps_backup_last_success_timestamp{class="A"} 11\n')

    def assert_no_scratch(self) -> None:
        self.assertEqual(self.drill_metric.read_text(), 'vps_restore_test_last_success_timestamp{class="A"} 11\n')
        self.assertFalse(any("kubectl" in item for item in self.events()), self.events())

    def seed_artifacts(
        self, omit: str | None = None, empty: str | None = None, truncated: str | None = None,
        variant_sql: str | None = None, drop_role: str | None = None,
    ) -> None:
        """Stage the artifacts by hand. `variant_sql` dumps an altered copy of the live database, so the
        dump lacks something live still has. `drop_role` removes one role from the globals file."""
        pg = self.staging / "class-A" / "pg"
        pg.mkdir(parents=True)
        source = "fixture"
        if variant_sql is not None:
            source = "fixture_variant"
            run(["docker", "exec", self.live, "createdb", "-U", "fixture", "-T", "fixture", source])
            self.addCleanup(subprocess.run, ["docker", "exec", self.live, "dropdb", "-U", "fixture",
                                             "--if-exists", source],
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
            run(["docker", "exec", self.live, "psql", "-v", "ON_ERROR_STOP=1", "-U", "fixture",
                 "-d", source, "-c", variant_sql])
        run(["docker", "exec", self.live, "sh", "-c",
             f'pg_dump -U fixture -Fc {source} -f /tmp/backup.dump; '
             'pg_dumpall -U fixture --globals-only -f /tmp/backup-globals.sql'])
        if drop_role is not None:
            run(["docker", "exec", self.live, "sh", "-c",
                 f"sed -i -E '/ROLE {drop_role}[ ;]|TO {drop_role}[ ;]|^GRANT {drop_role} /d' /tmp/backup-globals.sql"])
        for suffix, remote in ((".dump", "backup.dump"), ("-globals.sql", "backup-globals.sql")):
            if suffix == omit:
                continue
            dest = pg / ("gitorgasm-postgres" + suffix)
            run(["docker", "cp", self.live + ":/tmp/" + remote, str(dest)])
            if suffix == empty:
                dest.write_bytes(b"")
            if suffix == truncated:
                dest.write_bytes(dest.read_bytes()[:5])
        self.restic("backup", str(self.staging / "class-A"), str(self.raw), "--tag", "class-A")

    def psql(self, sql: str) -> None:
        run(["docker", "exec", self.live, "psql", "-v", "ON_ERROR_STOP=1",
             "-U", "fixture", "-d", "fixture", "-c", sql])

    def add_rls_fixture(self) -> None:
        """Two tables with row-level security, three roles (one BYPASSRLS), passwords and grants."""
        self.psql(
            "create role app_rw login password 'prod-secret-rw'; "
            "create role app_admin login bypassrls password 'prod-secret-admin'; "
            "create role app_ro nologin; "
            "grant app_ro to app_rw; "
            "create table tenant_notes(id integer primary key, tenant integer not null, body text); "
            "create table tenant_files(id integer primary key, tenant integer not null, name text); "
            "insert into tenant_notes values (1, 1, 'a'), (2, 2, 'b'); "
            "insert into tenant_files values (1, 1, 'f'); "
            "alter table tenant_notes enable row level security; "
            "alter table tenant_notes force row level security; "
            "alter table tenant_files enable row level security; "
            "create policy notes_by_tenant on tenant_notes for select to app_rw, app_ro "
            "using (tenant = current_setting('app.tenant', true)::int); "
            "create function public.tenant_allowed(t integer) returns boolean language sql "
            "security definer set search_path = public stable as 'select t = 1'; "
            "revoke execute on function public.tenant_allowed(integer) from public; "
            "grant execute on function public.tenant_allowed(integer) to app_rw; "
            "create sequence tenant_seq; "
            "grant usage, select on sequence tenant_seq to app_rw; "
            "create policy files_by_tenant on tenant_files to app_rw "
            "using (tenant = current_setting('app.tenant', true)::int or public.tenant_allowed(tenant)) "
            "with check (tenant = current_setting('app.tenant', true)::int); "
            "grant usage on schema public to app_rw, app_ro, app_admin; "
            "grant select on tenant_notes to app_ro; "
            "grant select (id, tenant) on tenant_files to app_ro; "
            "grant select, insert, update on tenant_notes, tenant_files to app_rw; "
            "grant all on tenant_notes, tenant_files to app_admin;")
        self.addCleanup(self.psql, "drop table if exists tenant_notes, tenant_files; "
                                   "drop function if exists public.tenant_allowed(integer); "
                                   "drop sequence if exists tenant_seq; "
                                   "drop owned by app_rw, app_admin, app_ro; "
                                   "drop role if exists app_rw, app_admin, app_ro")

    def add_bad_count_view(self) -> None:
        self.psql("create view fixture_bad_count as "
                  "select id from fixture_rows where 1/(id-id)>0")
        self.addCleanup(self.psql, "drop view if exists fixture_bad_count")

    def assert_failed_drill(self, message: str) -> None:
        output = self.script("vps-restore-test.sh", False)
        self.assertIn(message, output)
        self.assertNotIn("drill passed", output)
        self.assertEqual(self.drill_metric.read_text(),
                         'vps_restore_test_last_success_timestamp{class="A"} 11\n')
        self.assertFalse((self.base / "scratch" / "vps-restore-test-A").exists())
        self.assertFalse(Path(self.env["FIXTURE_NAMESPACE"]).exists())

    @contextmanager
    def background(self, args: list[str], log):
        """Keep concurrent fixtures finite, including when an assertion fails."""
        with subprocess.Popen(args, env=self.env, stdin=subprocess.PIPE,
                              stdout=log, stderr=subprocess.STDOUT, text=True) as process:
            try:
                yield process
            finally:
                if process.poll() is None:
                    process.terminate()
                try:
                    process.communicate(timeout=10)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.communicate(timeout=10)

    def wait_for(self, condition, message: str, timeout: float = 30) -> None:
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            if condition():
                return
            time.sleep(0.1)
        self.fail(message)

    def concurrent_promotion(self, release: bool) -> None:
        self.render(promotion_retry_lock="30s" if release else "2s")
        with tempfile.TemporaryFile(mode="w+") as lock_log, tempfile.TemporaryFile(mode="w+") as backup_log:
            with self.background(
                [RESTIC, "backup", "--stdin", "--stdin-filename", "concurrent-class-C-fixture",
                 "--tag", "untrusted-class-C"], lock_log,
            ) as blocker:
                def lock_ids() -> list[str]:
                    # restic writes `<id>-tmp-<number>` first and then renames it to `<id>`.
                    return [path.name for path in (self.repo / "locks").glob("*") if "-tmp-" not in path.name]

                self.wait_for(lock_ids, "real concurrent backup did not acquire its lock")
                lock_id = lock_ids()[0]
                lock = json.loads(self.restic("cat", "lock", lock_id).stdout)
                self.assertFalse(lock["exclusive"])
                self.assertEqual(lock["pid"], blocker.pid)
                with self.background(["bash", str(self.base / "vps-backup.sh"), "A"], backup_log) as backup:
                    def promotion_waiting() -> bool:
                        return "waiting up to" in os.pread(backup_log.fileno(), 1_048_576, 0).decode()

                    self.wait_for(promotion_waiting, "promotion did not wait for the real shared lock")
                    snapshots = json.loads(self.restic("snapshots", "--json", "--tag", "untrusted-class-A").stdout)
                    self.assertEqual(len(snapshots), 1)
                    completed_id = snapshots[0]["id"]
                    self.assert_unpublished()
                    if release:
                        self.assertIsNone(backup.poll(), "promotion exited before lock release")
                        blocker.communicate(input="synthetic concurrent class C data\n", timeout=30)
                        self.assertEqual(blocker.returncode, 0)
                    backup.communicate(timeout=60)
                    output = os.pread(backup_log.fileno(), 1_048_576, 0).decode()
                    if release:
                        self.assertEqual(backup.returncode, 0, output)
                    else:
                        self.assertNotEqual(backup.returncode, 0, output)
                        self.assertIn("cannot publish completed snapshot", output)
                        self.assertIsNone(blocker.poll(), "shared lock ended before promotion timed out")
                        blocker.communicate(input="synthetic concurrent class C data\n", timeout=30)
                        self.assertEqual(blocker.returncode, 0)
                if release:
                    promoted = json.loads(self.restic("snapshots", "--json", "--tag", "class-A").stdout)
                    self.assertEqual(len(promoted), 1)
                    self.assertEqual(promoted[0]["original"], completed_id)
                    self.assertNotIn("untrusted-class-A", promoted[0]["tags"])
                    self.assertNotEqual(self.backup_metric.read_text(),
                                        'vps_backup_last_success_timestamp{class="A"} 11\n')
                else:
                    self.assert_unpublished()
                    untrusted = json.loads(self.restic("snapshots", "--json", "--tag", "untrusted-class-A").stdout)
                    self.assertEqual([snapshot["id"] for snapshot in untrusted], [completed_id])

    def test_concurrent_shared_lock_releases_and_exact_snapshot_is_promoted(self) -> None:
        self.concurrent_promotion(release=True)

    def test_concurrent_shared_lock_timeout_stays_untrusted(self) -> None:
        self.concurrent_promotion(release=False)

    def test_failed_tag_write_cannot_publish_an_older_trusted_snapshot(self) -> None:
        self.script("vps-backup.sh", True)
        trusted = json.loads(self.restic("snapshots", "--json", "--tag", "class-A").stdout)
        self.backup_metric.write_text('vps_backup_last_success_timestamp{class="A"} 11\n')
        self.script("vps-backup.sh", False, FAIL_TAG_WRITE="1")
        self.assertEqual(
            json.loads(self.restic("snapshots", "--json", "--tag", "class-A").stdout),
            trusted,
        )
        self.assertEqual(self.backup_metric.read_text(),
                         'vps_backup_last_success_timestamp{class="A"} 11\n')
        untrusted = json.loads(self.restic("snapshots", "--json", "--tag", "untrusted-class-A").stdout)
        self.assertEqual(len(untrusted), 1)

    def test_live_count_query_error_preserves_drill_metric(self) -> None:
        self.script("vps-backup.sh", True)
        self.add_bad_count_view()
        self.assert_failed_drill("live table count query failed")

    def test_scratch_count_query_error_preserves_drill_metric(self) -> None:
        self.add_bad_count_view()
        self.script("vps-backup.sh", True)
        self.psql("drop view fixture_bad_count")
        self.assert_failed_drill("scratch table count query failed")

    def test_both_count_query_errors_cannot_compare_equal(self) -> None:
        self.add_bad_count_view()
        self.script("vps-backup.sh", True)
        self.assert_failed_drill("live table count query failed")

    def test_malformed_real_count_output_preserves_drill_metric(self) -> None:
        # PostgreSQL permits a newline in an identifier; never silently discard its count record.
        self.psql('create table "fixture_bad\ncount"(id integer)')
        self.addCleanup(self.psql, 'drop table if exists "fixture_bad\ncount"')
        self.script("vps-backup.sh", True)
        self.assert_failed_drill("table count comparison failed")

    def test_complete_backup_and_drill(self) -> None:
        self.script("vps-backup.sh", True)
        snapshots = json.loads(self.restic("snapshots", "--json", "--tag", "class-A").stdout)
        self.assertEqual(len(snapshots), 1)
        self.assertNotIn("untrusted-class-A", snapshots[0]["tags"])
        self.assertNotEqual(self.backup_metric.read_text(), 'vps_backup_last_success_timestamp{class="A"} 11\n')
        contents = self.restic("ls", snapshots[0]["id"]).stdout
        self.assertIn("gitorgasm-postgres.dump", contents)
        self.assertIn("gitorgasm-postgres-globals.sql", contents)
        self.assertIn(str(self.raw / "global" / "pg_control"), contents)
        self.events_path.write_text("")
        output = self.script("vps-restore-test.sh", True)
        self.assertIn("drill passed (class A)", output)
        self.assertIn("rows live=2 restored=2", output)
        self.assertNotEqual(self.drill_metric.read_text(), 'vps_restore_test_last_success_timestamp{class="A"} 11\n')
        commands = [item["kubectl"] for item in self.events() if "kubectl" in item]
        self.assertTrue(any("pg_restore" in command and "--exit-on-error" in command for command in commands))
        self.assertFalse(any("--no-owner" in command or "--no-privileges" in command for command in commands))
        self.assertTrue(any(command[:3] == ["delete", "namespace", "restore-test"] for command in commands))
        self.assertFalse((self.base / "scratch" / "vps-restore-test-A").exists())

    def test_rls_roles_policies_grants_and_logins_are_restored(self) -> None:
        self.add_rls_fixture()
        self.script("vps-backup.sh", True)
        output = self.script("vps-restore-test.sh", True)
        for expected in ("drill passed (class A)", "4 roles match", "3 row-level security flags match",
                         "2 policies match", "table and schema grants match", "column grants match",
                         "functions and EXECUTE grants match", "sequence grants match",
                         "3 login role(s) connected with their scratch password and ran select 1",
                         "restore and checks passed; elapsed:"):
            self.assertIn(expected, output)
        self.assertNotIn("prod-secret", output)
        self.assertIn("vps_restore_test_duration_seconds", self.drill_metric.read_text())
        commands = self.kubectl_commands()
        self.assertFalse(any("prod-secret" in " ".join(command) or "SCRAM-SHA-256" in " ".join(command)
                             for command in commands))

    def test_globals_without_a_required_role_fail_although_counts_match(self) -> None:
        self.add_rls_fixture()
        self.seed_artifacts(drop_role="app_ro")
        output = self.script("vps-restore-test.sh", False)
        self.assertIn("pg_restore failed", output)
        self.assertNotIn("drill passed", output)
        self.assertEqual(self.drill_metric.read_text(),
                         'vps_restore_test_last_success_timestamp{class="A"} 11\n')

    def test_dump_without_a_policy_fails(self) -> None:
        self.add_rls_fixture()
        self.seed_artifacts(variant_sql="drop policy files_by_tenant on tenant_files")
        output = self.script("vps-restore-test.sh", False)
        self.assertIn("policies differ, 1 object(s) — missing 1: public.tenant_files policy files_by_tenant", output)
        self.assertIn("policies comparison failed", output)
        self.assertNotIn("drill passed", output)

    def test_dump_without_a_grant_fails(self) -> None:
        self.add_rls_fixture()
        self.seed_artifacts(variant_sql="revoke insert on tenant_notes from app_rw")
        output = self.script("vps-restore-test.sh", False)
        self.assertIn("table and schema grants differ, 1 object(s) — changed 1: app_rw on public.tenant_notes", output)
        self.assertNotIn("drill passed", output)

    def add_many_tables(self) -> None:
        """400 tables with 63-character names (the identifier limit): the grants output exceeds 128 KiB."""
        names = [f"large_catalog_fixture_table_{i:04d}_" + "x" * 30 for i in range(400)]
        self.psql("; ".join(f"create table {name}(id integer)" for name in names)
                  + "; grant select on " + ", ".join(names) + " to app_rw, app_ro")
        self.addCleanup(self.psql, "drop table if exists " + ", ".join(names))
        self.large_table = names[0]

    def test_catalog_output_above_128_kib_still_compares(self) -> None:
        self.add_rls_fixture()
        self.add_many_tables()
        self.script("vps-backup.sh", True)
        output = self.script("vps-restore-test.sh", True)
        self.assertIn("table and schema grants match", output)
        self.assertIn("drill passed (class A)", output)
        # A lower bound of the grants output: one JSON row per non-system role and public table.
        sql = ("select sum(length(json_build_object('k', r.rolname || ' on public.' || c.relname, "
               "'v', 'SELECT')::text) + 1) from pg_roles r cross join pg_class c "
               "join pg_namespace n on n.oid = c.relnamespace where r.rolname !~ '^pg_' "
               "and n.nspname = 'public' and c.relkind = 'r'")
        size = int(run(["docker", "exec", self.live, "psql", "-U", "fixture", "-d", "fixture",
                        "-tA", "-c", sql]).stdout)
        self.assertGreater(size, 128 * 1024)

    def test_missing_grant_in_catalog_above_128_kib_names_the_object(self) -> None:
        self.add_rls_fixture()
        self.add_many_tables()
        self.seed_artifacts(variant_sql=f"revoke select on {self.large_table} from app_ro")
        output = self.script("vps-restore-test.sh", False)
        self.assertIn("rows live=", output)
        self.assertIn(f"table and schema grants differ, 1 object(s) — changed 1: app_ro on public.{self.large_table}", output)
        self.assertNotIn("drill passed", output)

    def test_dump_without_a_column_grant_fails(self) -> None:
        self.add_rls_fixture()
        self.seed_artifacts(variant_sql="revoke select (id, tenant) on tenant_files from app_ro")
        output = self.script("vps-restore-test.sh", False)
        self.assertIn("rows live=", output)
        self.assertIn("column grants differ, 1 object(s) — missing 1: app_ro on public.tenant_files columns", output)
        self.assertNotIn("drill passed", output)

    def test_dump_without_an_execute_grant_fails(self) -> None:
        self.add_rls_fixture()
        self.seed_artifacts(variant_sql="revoke execute on function public.tenant_allowed(integer) from app_rw")
        output = self.script("vps-restore-test.sh", False)
        self.assertIn("rows live=", output)
        self.assertIn("functions and EXECUTE grants differ, 1 object(s) — missing 1: "
                      "app_rw execute public.tenant_allowed(integer)", output)
        self.assertNotIn("drill passed", output)

    def test_failed_network_policy_fails_the_drill_before_any_scratch_pod(self) -> None:
        self.script("vps-backup.sh", True)
        output = self.script("vps-restore-test.sh", False, FAIL_NETPOL="1")
        self.assertIn("deny-all NetworkPolicy", output)
        self.assertNotIn("starting scratch pod", output)
        self.assertNotIn("drill passed", output)
        self.assertEqual(self.drill_metric.read_text(), 'vps_restore_test_last_success_timestamp{class="A"} 11\n')
        ps = run(["docker", "ps", "-a", "--filter", "name=" + self.env["FIXTURE_SCRATCH"], "--format", "{{.Names}}"])
        self.assertEqual(ps.stdout.strip(), "")

    def test_failed_dump_keeps_other_target_diagnostics(self) -> None:
        shutil.rmtree(self.raw)
        output = self.script("vps-backup.sh", False, FAIL_DUMP="1")
        self.assertIn("FAILED: gitorgasm/postgres", output)
        self.assertIn("file path", output)
        self.assert_unpublished()
        self.assertFalse(any("restic" in item for item in self.events()))

    def test_failed_globals_copy_does_not_publish_dump_only_snapshot(self) -> None:
        self.script("vps-backup.sh", False, FAIL_GLOBALS_COPY="1")
        self.assertTrue((self.staging / "class-A/pg/gitorgasm-postgres.dump").exists())
        self.assert_unpublished()
        self.assertFalse(any("restic" in item for item in self.events()))

    def test_registry_failures_cannot_be_empty_success(self) -> None:
        for content in ("[", "{}", "[]", '[{"class":"A","engine":"postgres"}]'):
            with self.subTest(content=content):
                self.registry.write_text(content)
                self.script("vps-backup.sh", False)
                self.script("vps-restore-test.sh", False)
                self.assert_unpublished()
                self.assert_no_scratch()
        self.registry.unlink()
        self.script("vps-backup.sh", False)
        self.script("vps-restore-test.sh", False)
        self.assert_unpublished()
        self.assert_no_scratch()

    def test_unconfigured_repository_is_not_success(self) -> None:
        self.render(repository="")
        self.script("vps-backup.sh", False)
        self.script("vps-restore-test.sh", False)
        self.assert_unpublished()
        self.assertEqual(self.drill_metric.read_text(), 'vps_restore_test_last_success_timestamp{class="A"} 11\n')

    def test_missing_repository_is_not_success(self) -> None:
        self.render(repository=str(self.base / "does-not-exist"))
        self.script("vps-backup.sh", False)
        self.assert_unpublished()

    def test_real_partial_restic_snapshot_stays_untrusted(self) -> None:
        unreadable = self.raw / "cannot-read"
        unreadable.write_bytes(b"synthetic unreadable data")
        self.script("vps-backup.sh", False, UNREADABLE_AT_BACKUP=str(unreadable))
        self.assertIn({"restic": "backup", "rc": 3}, self.events())
        snapshots = json.loads(self.restic("snapshots", "--json").stdout)
        self.assertEqual(len(snapshots), 1, snapshots)
        self.assertIn("untrusted-class-A", snapshots[0]["tags"])
        self.assert_unpublished()
        self.events_path.write_text("")
        self.script("vps-restore-test.sh", False)
        self.assert_no_scratch()

    def test_missing_dump_refuses_drill_before_scratch(self) -> None:
        self.seed_artifacts(omit=".dump")
        self.script("vps-restore-test.sh", False)
        self.assert_no_scratch()

    def test_missing_globals_refuses_drill_before_scratch(self) -> None:
        self.seed_artifacts(omit="-globals.sql")
        self.script("vps-restore-test.sh", False)
        self.assert_no_scratch()

    def test_empty_dump_refuses_drill_before_scratch(self) -> None:
        self.seed_artifacts(empty=".dump")
        self.script("vps-restore-test.sh", False)
        self.assert_no_scratch()

    def test_empty_globals_refuses_drill_before_scratch(self) -> None:
        self.seed_artifacts(empty="-globals.sql")
        self.script("vps-restore-test.sh", False)
        self.assert_no_scratch()

    def test_truncated_globals_refuses_drill_before_scratch(self) -> None:
        self.seed_artifacts(truncated="-globals.sql")
        self.script("vps-restore-test.sh", False)
        self.assert_no_scratch()

    def test_truncated_dump_refuses_import_after_real_toc_check(self) -> None:
        self.seed_artifacts(truncated=".dump")
        output = self.script("vps-restore-test.sh", False)
        self.assertIn("refusing import", output)
        self.assertEqual(self.drill_metric.read_text(), 'vps_restore_test_last_success_timestamp{class="A"} 11\n')
        commands = [item["kubectl"] for item in self.events() if "kubectl" in item]
        self.assertFalse(any("pg_restore" in command and "--exit-on-error" in command for command in commands))

    def test_real_restic_restore_read_failure_refuses_scratch(self) -> None:
        self.seed_artifacts()
        # Corrupt only synthetic disposable repository packs, never a real backup repository.
        for pack in (self.repo / "data").glob("*/*"):
            pack.chmod(0o600)
            pack.write_bytes(b"deliberate disposable-fixture corruption")
        output = self.script("vps-restore-test.sh", False)
        self.assertIn("restic restore returned non-zero", output)
        self.assert_no_scratch()

    def test_sqlite_consistent_copy_and_file_target_remain_supported(self) -> None:
        source = self.raw / "fixture.db"
        with closing(sqlite3.connect(source)) as conn, conn:
            conn.execute("create table fixture_rows(id integer)")
            conn.executemany("insert into fixture_rows values (?)", [(1,), (2,)])
        self.targets = [{"namespace": "monitoring", "workload": "grafana", "engine": "file",
                         "class": "A", "path": str(self.raw), "sqlite": "fixture.db"}]
        self.registry.write_text(json.dumps(self.targets))
        self.script("vps-backup.sh", True)
        copied = self.staging / "class-A" / "monitoring-grafana.db"
        with closing(sqlite3.connect(copied)) as conn:
            self.assertEqual(conn.execute("select count(*) from fixture_rows").fetchone()[0], 2)
        files = self.restic("ls", "latest", "--tag", "class-A").stdout
        self.assertIn(str(copied), files)
        self.assertNotIn(str(source), files)
        self.script("vps-restore-test.sh", True)

    def wrap_command(self, name: str, body: str) -> None:
        wrapper = self.bin / name
        wrapper.write_text("#!/usr/bin/env bash\n" + body)
        wrapper.chmod(0o755)

    def file_target_with_mixed_names(self) -> None:
        for name in ("Zebra", "apple", "_mango", "Banana split", "banana-split"):
            (self.raw / name).write_text("synthetic\n")
        # coreutils of Ubuntu 26.04: sort follows the locale, comm compares bytes.
        self.wrap_command("sort", f'[ "${{LC_ALL:-}}" = C ] && exec {shutil.which("sort")} "$@"\n'
                                  f'LC_ALL=C exec {shutil.which("sort")} -f "$@"\n')
        self.wrap_command("comm", f'LC_ALL=C exec {shutil.which("comm")} --check-order "$@"\n')
        self.targets = [{"namespace": "vcap-staging", "workload": "raw", "engine": "file",
                         "class": "A", "path": str(self.raw)}]
        self.registry.write_text(json.dumps(self.targets))
        self.script("vps-backup.sh", True)

    def test_file_names_that_a_locale_orders_differently_are_compared(self) -> None:
        self.file_target_with_mixed_names()
        output = self.script("vps-restore-test.sh", True)
        self.assertNotIn("sorted order", output)
        self.assertIn(f"{self.raw}: 8 restored objects, all present live (8 live)", output)
        (self.raw / "Zebra").unlink()
        output = self.script("vps-restore-test.sh", False)
        self.assertIn("1 object(s) restored from", output)
        self.assertIn("first: ./Zebra", output)

    def test_failed_file_comparison_fails_the_drill(self) -> None:
        self.file_target_with_mixed_names()
        self.wrap_command("comm", "exit 1\n")
        self.assert_failed_drill("could not be compared with the live directory")

    # Registry publication (ansible/roles/backup/tasks/registry.yml), run for real by ansible-playbook
    # against temporary paths. `gitorgasm/postgres` stands in for a newly added database target, routed
    # to the Docker fixture so acceptance is a real pg_dump; `memory-book` is an already-active target
    # the adapter cannot serve, so probing it would fail the run.
    def registry_targets(self) -> tuple[list[dict], list[dict]]:
        active = [{"namespace": "memory-book", "workload": "memory-book-postgres", "engine": "postgres", "class": "C"}]
        added = [
            {"namespace": "gitorgasm", "workload": "postgres", "engine": "postgres", "class": "C"},
            {"namespace": "recruitment-2026-dev", "workload": "recruitment-seaweedfs", "engine": "file",
             "path": str(self.base / "recruitment-seaweedfs"), "class": "C"},
        ]
        return active, active + added

    def publish_registry(self, desired: list[dict], success: bool, check: bool = False, **extra: str) -> str:
        ansible = shutil.which("ansible-playbook")
        if not ansible:
            raise RuntimeError("required executable not found: ansible-playbook")
        play = self.base / "play"
        (play / "files").mkdir(parents=True, exist_ok=True)
        (play / "files" / "backup-targets.yaml").write_text(json.dumps(desired))
        (play / "ansible.cfg").write_text("[defaults]\n")
        (play / "site.yml").write_text(
            "- hosts: localhost\n  gather_facts: false\n  tasks:\n"
            "    - ansible.builtin.include_role:\n        name: backup\n        tasks_from: registry\n")
        args = [ansible, "-i", "localhost,", "-c", "local", str(play / "site.yml"), "-e", json.dumps({
            "backup_targets_path": str(self.base / "active-targets.yaml"),
            "ansible_python_interpreter": sys.executable,
        })]
        if check:
            args.append("--check")
        result = subprocess.run(
            args, cwd=play, text=True, capture_output=True, timeout=300,
            env=dict(self.env, ANSIBLE_CONFIG=str(play / "ansible.cfg"),
                     ANSIBLE_ROLES_PATH=str(ROOT / "ansible/roles"), ANSIBLE_NOCOLOR="1", **extra))
        output = result.stdout + result.stderr
        if success:
            self.assertEqual(result.returncode, 0, output)
        else:
            self.assertNotEqual(result.returncode, 0, output)
        return output

    def kubectl_commands(self) -> list[list[str]]:
        return [item["kubectl"] for item in self.events() if "kubectl" in item]

    def test_registry_refuses_unready_added_targets_and_keeps_active(self) -> None:
        active, desired = self.registry_targets()
        registry = self.base / "active-targets.yaml"
        registry.write_text(json.dumps(active))
        for check in (False, True):
            output = self.publish_registry(desired, False, check=check, FIXTURE_NO_RUNNING_POD="1")
            self.assertIn("Refusing to publish", output)
            self.assertIn("no Running pod matching 'postgres' in namespace 'gitorgasm'", output)
            self.assertIn("recruitment-seaweedfs", output)
            self.assertIn("is missing", output)
            self.assertEqual(registry.read_text(), json.dumps(active))
        commands = self.kubectl_commands()
        self.assertTrue(commands)
        self.assertFalse(any("exec" in command or "memory-book" in command for command in commands), commands)

    def test_registry_refuses_failed_dump_and_keeps_active(self) -> None:
        active, desired = self.registry_targets()
        registry = self.base / "active-targets.yaml"
        registry.write_text(json.dumps(active))
        (self.base / "recruitment-seaweedfs").mkdir()
        output = self.publish_registry(desired, False, FAIL_DUMP="1")
        self.assertIn("gitorgasm/postgres (postgres)", output)
        self.assertEqual(registry.read_text(), json.dumps(active))

    def test_registry_publishes_complete_desired_after_real_dump_acceptance(self) -> None:
        active, desired = self.registry_targets()
        registry = self.base / "active-targets.yaml"
        registry.write_text(json.dumps(active))
        (self.base / "recruitment-seaweedfs").mkdir()
        self.publish_registry(desired, True)
        self.assertEqual(registry.read_text(), json.dumps(desired))
        commands = self.kubectl_commands()
        self.assertTrue(any(command[:4] == ["exec", "-n", "gitorgasm", "postgres-0"] for command in commands), commands)
        self.assertFalse(any("memory-book" in command for command in commands), commands)

    def test_registry_first_install_publishes_without_probes(self) -> None:
        _, desired = self.registry_targets()
        registry = self.base / "active-targets.yaml"
        self.publish_registry(desired, True, FIXTURE_NO_RUNNING_POD="1")
        self.assertEqual(registry.read_text(), json.dumps(desired))
        self.assertEqual(self.kubectl_commands(), [])


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--kubectl":
        sys.exit(kubectl_adapter(sys.argv[2:]))
    if len(sys.argv) > 1 and sys.argv[1] == "--restic":
        sys.exit(restic_adapter(sys.argv[2:]))
    unittest.main(verbosity=2)
