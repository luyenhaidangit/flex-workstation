# Server access setup (one time per machine and per server)

Run when a new person clones the workspace or the prod server changes. Keep both
sides in sync, otherwise the alias exists but SSH fails or the guard rejects it.

## Local side (Windows, script owns it)

1. Copy `scripts/windows/prod-access.env.example` to `.local/prod-access.env`
   (gitignored) and fill `PROD_HOST`, `PROD_PORT`, `PROD_USER`. No password.
2. Run `scripts\windows\SETUP_PROD_ACCESS.cmd`. It creates the dedicated key
   `~/.ssh/flex_prod_agent`, writes the managed `flex-prod-app` block in
   `~/.ssh/config`, and prints the server-side commands below with the public key filled in.
3. Verify with `scripts\windows\SETUP_PROD_ACCESS.cmd -Check`. It exits 1 on any
   drift (missing key, alias differs from `.local/prod-access.env`, host key untrusted,
   key not installed on the server). Re-run without `-Check` to normalize.

Never edit the managed block by hand and never copy another person's private key:
one key per person, so access can be revoked individually.

## Server side (the person with admin access runs it; the agent never does)

Prefer a least-privilege user. Create it only when `PROD_USER` is not `root`:

```bash
adduser --disabled-password --gecos "" <user>
usermod -aG adm,systemd-journal <user>
```

Install the public key (the script prints this line with the key already filled in):

```bash
install -d -m 700 -o <user> -g <user> <home>/.ssh
echo 'no-port-forwarding,no-agent-forwarding,no-X11-forwarding <public key>' >> <home>/.ssh/authorized_keys
chown <user>:<user> <home>/.ssh/authorized_keys && chmod 600 <home>/.ssh/authorized_keys
```

For `root`, check `sshd -T | grep permitrootlogin`: `no` rejects key login.
Add the user to `docker` only when `docker ps`/`docker logs` are needed (root-equivalent).

## Changing server or rotating access

- New server: update `.local/prod-access.env`, re-run the script, connect once by hand
  to trust the new host key (compare the fingerprint through the provider console),
  then install the public key on the new server.
- Revoke a person: delete their line from `authorized_keys` on the server.
- Key leaked or password pasted in chat: remove the key line and rotate the password.
