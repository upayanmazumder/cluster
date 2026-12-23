## Summary

<!-- One sentence: what the app is and what this PR registers. -->

## Tenant project PR

<!-- Link to the merged PR in your own project. -->

## Final intake

```yaml
# Paste the final intake block here, from "# --- intake begin ---" to "# --- intake end ---".
```

## Shape

<!-- helm-git, helm-repo, kustomize-git or cluster-kustomize. -->

## Files changed

<!-- List every path that this PR adds or changes. -->

## Owner actions needed

- [ ] Encrypt secrets. Key names:
- [ ] Create the host data directory
- [ ] Register the backup
- [ ] Send the webhook secret
- [ ] Add the private repo deploy key
- [ ] Add the private image pull Secret
- [ ] Add Cloudflare Access
- [ ] Approve the budget exception

## Local checks run

<!-- Each command and its result. -->

## Confirmations

- [ ] This PR holds no plaintext secrets.
- [ ] This PR holds no email addresses.
- [ ] The tenant repo grep from hard rule 1 returns nothing.
- [ ] The images are public and `amd64`.
- [ ] I added a changelog entry.
