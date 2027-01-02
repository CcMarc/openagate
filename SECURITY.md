# Security Policy

Open a Gate leads people from one private environment into another, so
security reports get priority over every other kind of issue.

## Reporting a vulnerability

Please do NOT open a public GitHub issue for anything security related.

Report privately via **GitHub's private vulnerability reporting** on this
repository (Security tab > Report a vulnerability). It covers the files in
here, the calls and the website openagate.com. Say what happens, how to see
it, and what somebody could do with it.

You will get an acknowledgement, and a fix or a considered response before
any public disclosure. Please allow a reasonable disclosure window. This
project is maintained on a best effort basis.

## A world that does harm

A world in the phone book harms its visitors, claims to be somebody else,
or shows what it should not? [Open an issue](https://github.com/CcMarc/openagate/issues)
with its five signs. It can be taken out at once.

Please do not try things on other people's worlds. For testing there is
`0000H`, with the code `TEST-GATE`.

## Supported versions

| Version | Supported |
| ------- | --------- |
| Latest release | Yes |
| Older releases | Upgrade to the latest release first |

## Scope notes

- A web address stands in the phone book only after its owner has put a
  proof on it, and after a person has looked at it. Any way around either
  is in scope.
- The network keeps keys and codes only as fingerprints. Beside each code
  lies the code itself, locked with the key of its owner, so only that
  owner can read it again. Any other way to read one is in scope.
- A key that was replaced, and the key of a world that was taken out, stop
  working at once.
- A pass opens one world, once, within two minutes. After five wrong codes
  for one world a gate has to wait for an hour. Bypasses are in scope.
- The address of a private world is not a secret. It comes with a pass, and
  worlds that ask with a key see it. What protects such a world is its own
  door.
- Names, lines and news in the phone book are written by the owners of the
  worlds. Any way to get more than plain text out of them is in scope.
- The network keeps nothing about visitors. Anything that says otherwise is
  in scope.
- No file in here loads code from the network or changes itself. The
  network can name a newer version, and the gate shows that as a lamp.
  Any way to get more than these two lines of text in is in scope.
- A picture of a world is drawn anew by the network before anybody gets
  it. A gate takes pictures only from the network or from its own server.

## What you have to do yourself

- Keep your key on your server. It is never needed in a page.
- Put the server part that uses it behind your own sign-in. Whoever reaches
  it visits in your name.
- Keep the files from here on your own host. A script that is loaded from
  somebody else's could read your page.
- Show a copy of your system, never the live one. [WORLD.md](WORLD.md)
  says how.
- Show names, lines and news as text, never as HTML, and let no AI take
  them for an instruction.
- Open other worlds in a tab of their own, with `noopener noreferrer`,
  never inside your page.
