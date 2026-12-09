# Security policy

## Reporting a vulnerability

Please don't open a public issue. Report it privately from the repository's
**Security** tab → **Report a vulnerability** (GitHub private vulnerability
reporting). Include what is affected, how to reproduce it and the version.

## Commands in comments

Maintainers never ask you to paste a command that downloads and runs a script
(`irm … | iex`, `curl … | sh`). If someone answers an issue with one, don't run
it: that is how malware is spread on GitHub. The Comment guard workflow
(`.github/workflows/comment-guard.yml`) removes the ones it recognizes; report
any it misses.
