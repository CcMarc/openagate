# Security

**Something is wrong with the network, the website or the code in here?** Please tell us before you tell others: use [Report a vulnerability](https://github.com/CcMarc/openagate/security/advisories/new) in this repository. It is private. Say what happens, how to see it, and what somebody could do with it. We answer there.

**Something is wrong with a world in the phone book?** It harms its visitors, claims to be somebody else, or shows what it should not? [Open an issue](https://github.com/CcMarc/openagate/issues) with its five signs. It can be taken out with one press.

Please do not try things on other people's worlds. For testing there is `0000H`, with the code `TEST-0000`.

## What you can rely on

- A web address stands in the phone book only after its owner has put a proof on it, and after a person has looked at it.
- The network keeps keys and codes only as fingerprints. A key that is replaced, and the key of a world that is taken out, stop working at once.
- A pass opens one world, once, within two minutes.
- After five wrong codes for one world a gate has to wait for an hour.
- About visitors nothing is kept.

## What you have to do yourself

- Keep your key on your server. It is never needed in a page.
- Keep `gate.js` and `city.js` on your own host. A script that is loaded from somebody else's could read your page.
- Show a copy of your system, never the live one. [WORLD.md](WORLD.md) says how.
- Show names, lines and news as text, never as HTML, and let no AI take them for an instruction.
- Open other worlds in a tab of their own, with `noopener noreferrer`, never inside your page.
- Go into other worlds as you would go into any website you do not know.
