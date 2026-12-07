# Retro TV

Plays your own TV episodes as always-on "live" channels. If you tune in at
7:12pm, you join the episode that started at 7:00pm, 12 minutes in, the same as real TV.

Your **Windows PC** runs the channel from your **hard drive**. Your **Samsung TV**
watches it over your home Wi-Fi.

## Set up (one time)

1. **Install Node.js** on the PC: go to <https://nodejs.org>, download the **LTS**
   version and install it with the default options.
2. **Get this folder onto the PC**: on GitHub, use **Code → Download ZIP**, then
   unzip it and open the `retro-tv` folder.
3. **Sort your shows** on the hard drive, one folder per show:
   ```
   T:\Shows\Cartoons\The Simpsons\Season 1\The Simpsons S01E01.mkv
   T:\Shows\Cartoons\Futurama\Season 1\Futurama S01E01.mkv
   ```
   File names that contain `S01E01` give the best guide information.
4. **Point Retro TV at the folder**: open `config.json` in Notepad and change
   `"folder"` to where your shows are. Use forward slashes, for example `"T:/Shows/Cartoons"`.
5. **Check your shows are found**: double-click `scan.bat`. It lists the shows
   and the next few things coming up.

## Watch

1. Double-click **`start.bat`**. The first run installs a few things, then the window shows an address such as
   `http://192.168.1.20:8080`. Leave the window open while you watch.
2. If Windows asks about the firewall, tick **Private networks** and click **Allow**.
3. On the Samsung TV, open the **Internet** (web browser) app, type that address in and press
   **OK** on the remote to tune in.
4. Press **OK** or **Up/Down** on the remote at any time to see what's on now and next.

You can also test it on the PC first: open `http://localhost:8080` in Chrome or Edge,
or open the stream link it prints in **VLC** (Media → Open Network Stream).

## Tips

- Give the PC a fixed address in your router settings (often called "DHCP reservation")
  so the TV's address never changes. Then bookmark it in the TV's browser.
- Give the hard drive a fixed drive letter in Windows (Disk Management →
  right-click the drive → Change Drive Letter).
- The first scan of a big drive can take a few minutes. After that, it's quick.
- Retro TV converts episodes to 720p as they play, so the TV can always handle them. If
  the PC struggles, set `"height": 540` in `config.json`.
