# ICAR-CRIDA contingency-plan corpus (the meghmitra ingest job)

**Status: Adhigrahan Radar replaced the application that this job served, and the job manifest is deleted.** This
runbook exists because the job held knowledge that took real debugging to get. The manifest that held it
(`k8s/apps/meghmitra/jobs/ingest-corpus-job.yaml`, a ConfigMap-embedded `download_dacp.py`) is gone from the
working tree as of 2026-09-29 (CLEAN-001). The full script is in git history (`git log --follow --
k8s/apps/meghmitra/jobs/ingest-corpus-job.yaml`). If anyone needs it again, it belongs in the repository of
the application that owns it, not here.

## What it did

The job downloaded every **District Agriculture Contingency Plan (DACP)** PDF from ICAR-CRIDA's public index
(`https://www.icar-crida.res.in/Crop_Contingency_Plan.html`) into `data/raw/<State>/<filename>.pdf`. These
PDFs were the corpus that the application then ingested. The job ran as a one-off `Job` applied from this
repository. It never ran as a CronJob or in an image build, because it needs outbound internet access to one
specific government host and it writes into the application's data tree.

## The four things that cost time, kept here so they cost it only once

1. **The index HTML is malformed.** Many `<a>` tags are never closed, so a strict parser refuses it. The
   script read the page in order and looked for a state header. It took every PDF anchor after that header
   as part of that state, and it tolerated the missing `</a>`. It used a tolerant scan, not a parser.
2. **Cluster egress to `icar-crida.res.in` is slow and unreliable, and the job cannot run without it.**
   The whole run depends on the first request. With a plain 30 s timeout and no retry, requests timed out
   again and again over several attempts. The script used a generous timeout *with* retries instead. A
   one-off blip and a systemic problem look the same here. If the first fetch fails, treat it as a
   systemic problem.
3. **The server's directory casing does not match the links on the index page** for a few documents
   (case-sensitive IIS on the backend). The workaround was to retry with a lowercase directory component
   before the script gave up. That is why a few files needed two attempts, and why "it failed once" did
   not prove that a document was broken.
4. **One bad file must not destroy the batch.** Downloads ran in a `ThreadPoolExecutor` (`--workers 12`).
   The script isolated errors per file and set a `subprocess` timeout. A hung connection could still outlive
   that timeout. That is why the script handled errors explicitly around each future, not around the pool.

## Behaviour worth relying on if it is revived

- **Idempotent:** the script skips an existing file that is non-empty, larger than 1 KB and starts with
  `%PDF`. So a new run picks up only the documents that ICAR-CRIDA adds or renames. There is no manifest of
  what "should" exist. The index is the source of truth on every run.
- **Writes are atomic-ish:** each download goes to a `.part` file. The script then renames the file into
  place. So an interrupted run leaves no half-PDF that a later run would treat as valid.
- **Destination is the application's data tree.** Anyone who revives this job must decide where that tree
  is now. Under the replacement application, it is not the same path.
