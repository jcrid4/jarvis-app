# Retro TV: Plan

Old shows I like, played as live TV channels on the Samsung TV.
The code lives in [`retro-tv/`](retro-tv/README.md).

## Setup
- Shows on an external **hard drive**, plugged into a **Windows PC** that runs the server.
- Watched on a **Samsung smart TV** (model still to check: Settings → Support → About This TV).
- Built with Node.js + FFmpeg, streamed as HLS over the home network.

## Channel lineup

| # | Channel | Shows | Play order |
|---|---|---|---|
| 1 | **Toons After Dark** | The Simpsons, Futurama, South Park, Daria | Shuffle |
| 2 | **Sitcom Central** | Parks and Recreation, The Office, Friends, Seinfeld, Everybody Loves Raymond, Community | Shuffle |
| 3 | **After School** | Kim Possible, Recess, The Fairly OddParents, SpongeBob SquarePants, CatDog, Rugrats, Hey Arnold!, Codename: Kids Next Door, Ed, Edd n Eddy, Johnny Bravo, Dexter's Laboratory, Jimmy Neutron: Boy Genius, The Wild Thornberrys | Shuffle |
| 4 | **Saturday Morning** | Pokémon, Digimon, Dragon Ball Z, Jackie Chan Adventures, Avatar: The Last Airbender, Samurai Jack | In episode order |

Hard drive layout:
```
Shows/
  Cartoons/          -> Toons After Dark
  Sitcoms/           -> Sitcom Central
  After School/
  Saturday Morning/
```

## Phases

- [ ] **0. Prepare:** sort the hard drive into the folders above, give it a fixed drive letter and check the TV model.
- [x] **1. Library scanner:** finds episodes and measures their length (`npm run scan` / `scan.bat`).
- [x] **2. Scheduler:** a never-ending lineup worked out from the clock, with shuffle or in-order play.
- [x] **3. Live streamer:** FFmpeg plays the lineup as one continuous live stream.
- [x] **4. TV test page:** open the PC's address in the Samsung TV's web browser, with a Now/Next banner.
- [ ] **4b. Test on the real TV** with **channel 1 only** (Toons After Dark).
- [ ] **5. Proper Samsung TV app:** install it with Developer Mode and Tizen Studio, add Up/Down channel changing and a guide grid.
- [ ] **6. Add the other channels:** Sitcom Central, After School and Saturday Morning.
- [ ] **7. Extras:** time slots (Saturday Morning on weekend mornings, South Park after 9pm),
      remembering progress in in-order shows, channel logos, bumpers between shows and auto-start with Windows.

## Known limits (first version)
- The PC and hard drive must be on to watch.
- In-order channels follow the clock rather than remembering where you stopped (planned for phase 7).
- The schedule reshuffles when shows are added or removed.
