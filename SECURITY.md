# Security

Subcontinent Civ is a static site (<https://maps.mmahad.com>) with no accounts, no server-side code and no user
data beyond browser preferences. Security issues can still matter: the Content-Security-Policy in
`app/public/_headers`, URL parameters (`?city=`, `?pedia=`, `?compare=` …), rendered Civilopedia text and links,
the opt-in analytics, and the build scripts.

## Reporting a vulnerability

* Please report it privately through GitHub: on the repository page open **Security → Report a vulnerability**
  (GitHub private vulnerability reporting).
* If that option is not available, open a regular issue that says only that you have a security report, with no
  details, and a private channel will be arranged.
* Include the affected URL or file, steps to reproduce, and the impact you expect.

Please do not post exploit details in public issues or pull requests before a fix is deployed. Only the current
production site and the `main` branch are supported.

Data errors (a wrong number, a misplaced city) are not security issues: report them as ordinary issues, as described
in [CONTRIBUTING.md](CONTRIBUTING.md).
