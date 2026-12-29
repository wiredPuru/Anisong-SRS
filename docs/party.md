# Hosting a party

One computer runs the game. It shows the video on a screen, and players join from their
phones with just a name. Players install nothing.

## 1. Start it

1. Download the zip for your system from
   [Releases](https://github.com/wiredPuru/Anisong-SRS/releases/latest) and unzip it.
   Keep all the files together.
2. Run `gaq-party` (`gaq-party.exe` on Windows). A window with text opens. Leave it open,
   since closing it ends the party.
3. The host panel opens in your browser. Choose a password and log in.

The first time, your system may warn you, because the program is not signed:

- **Windows:** click **More info**, then **Run anyway**. If the firewall asks, allow it on
  private networks, or phones can't join.
- **macOS:** open **System Settings > Privacy & Security** and click **Open Anyway**. If macOS
  asks about devices on your local network, allow it.

## 2. Open the screen

On the same computer, open <http://127.0.0.1:4000> in another browser window, put it on the TV
or share it on a call, and click **Click to start**. The sound comes from this window.

Keep the host panel to yourself, because it shows the answers.

## 3. Let players join

**Everyone on the same Wi-Fi:** the screen shows the address to type on a phone. Nothing to set
up.

**Friends somewhere else:** use the online link below, and share the screen on a call so they
can see and hear it.

## 4. Pick songs

You don't need any songs of your own. In **New game**, find **Endless playlist**, tick **Songs
outside my cards and decks**, and press **Start endless game**.

To use your own decks, add songs in the main app, `gaq-srs`. Both programs share one library.

## Online link

This gives players an `https://` link that works from anywhere. It uses Cloudflare's free tunnel
and needs no account.

1. Install `cloudflared` on the host computer:
   - **macOS** (with [Homebrew](https://brew.sh)): `brew install cloudflared`
   - **Windows** (in PowerShell): `winget install Cloudflare.cloudflared`
   - **Linux:** see [Cloudflare's downloads](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/)
2. Restart `gaq-party`.
3. At the top of the host panel, next to **Online link**, press **Start**. The link appears there
   and on the screen after a few seconds. Click it to copy it.

Only the page players join on is reachable through the link, not the host panel or your library.
Anyone with the link can join, so share it only with your players. It closes when you press
**Stop** or close the program, and each start gives a new link.

### Using your own domain (optional)

With a domain on Cloudflare, the link stays the same every time. Do this once, using your own
address in place of `party.example.com`:

```sh
cloudflared tunnel login
cloudflared tunnel create gaq-party
cloudflared tunnel route dns gaq-party party.example.com
```

Then create a file named `party-domain.json` in the folder `gaq-party` prints next to **Library
and decks from** when it starts:

```json
{ "hostname": "party.example.com", "tunnel": "gaq-party" }
```

Restart `gaq-party`, and **Start** uses your domain. Keep the files `cloudflared` saves in its
`.cloudflared` folder private, since they give access to your tunnel.

## Extras

Everything above works without these.

| Install | For |
| --- | --- |
| `yt-dlp` and `ffmpeg` | Playing YouTube videos |
| `ffmpeg` and a signed-in [Claude Code](https://claude.com/claude-code) | Hiding titles that appear in the video |

## If something goes wrong

- **A phone can't open the address:** check that it is on the same Wi-Fi and that the firewall
  allows `gaq-party`. Guest Wi-Fi often blocks this, and the online link gets around it.
- **"Is another copy of GAQ Party running?":** close the other window first.
- **Forgot the host password:** open the host panel on the host computer itself, where you can set
  a new one.
- **Show the game on another device's browser:** set `GAQ_PARTY_DISPLAY_LAN=1` before starting. It
  then prints an address for that device.

## Running from source

With [Bun](https://bun.sh) installed:

```sh
cd nuxt-app
bun install
bun run build
bun run party
```
