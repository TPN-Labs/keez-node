# Security Policy

## Supported versions

Security fixes are released for the latest published version of `keez-invoicing` only. Upgrade to it before
reporting a problem, in case it is already fixed.

| Version        | Supported |
| -------------- | --------- |
| Latest release | Yes       |
| Older releases | No        |

## Reporting a vulnerability

Do not open a public issue or pull request for a security problem: this repository is public, so the details
would be visible to everyone before a fix is available.

Report it privately through GitHub instead:
[Report a vulnerability](https://github.com/TPN-Labs/keez-node/security/advisories/new)
(the "Security" tab of this repository, then "Report a vulnerability").

If that page is not available, open an issue that only asks the maintainers for a private way to reach them. Do
not describe the problem in it, not even in general terms.

Include:

- the version of `keez-invoicing` and of Node.js,
- what an attacker can do, and under which conditions,
- the steps or a short script that show the problem.

Never include real credentials: no Keez application ID, client EID, secret or bearer token, and no invoices or
partner data of a real company. Use the Keez staging environment and made-up data.

## What to expect

- We aim to answer within a few working days and say whether the report is accepted.
- A fix or a mitigation for an accepted report as soon as it is ready, released as a new version and listed under
  "Security" in [CHANGELOG.md](CHANGELOG.md).
- Credit in the release notes, unless you ask not to be named.

## Scope

This policy covers the code of this library. Problems in the Keez API itself, or in the Keez web application,
should be reported to [Keez](https://keez.ro).
