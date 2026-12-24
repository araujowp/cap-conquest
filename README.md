# cap-conquest

Online 2D multiplayer territory capture game ("jogo dos pontinhos") on a **7×9** dot grid, built with React, Vite, JavaScript, and Supabase.

## Features
- Real-time 2-player online matches across separate devices
- Dark-mode responsive interface (mobile-first and desktop)
- Server-processed matchmaking queue (2-second interval)
- Server-tracked 15-second turn timer with automatic timeout loss

## Game Rules
- **Board:** 7×9 rectangular dot grid with generous margins and touch-friendly spacing.
- **Connections:** Horizontal and vertical lines between adjacent dots only (no diagonals).
- **Closing Areas:** Any closed shape is accepted. Closing an area passes the turn to the opponent, blocks internal dots, and leaves only external border connections available.
- **Winning Condition:**
  1. Largest single captured area
  2. Tie-breaker: largest total captured area
  3. If both are equal, the match ends in a draw
- **Turn Timer:** 15 seconds per move (validated on the server). Running out of time results in an automatic loss.

## Tech Stack
- **Frontend:** React, Vite, JavaScript
- **Runtime:** Node.js 22.24.0
- **Backend / Realtime:** Supabase (PostgreSQL, Realtime, RPC)
- **Hosting:** GitHub Pages

## Requirements

- Node.js 22.24.0
- npm compatível com Node.js 22.24.0

## Local Setup

1. Clone the repository:
   ```bash
   git clone [https://github.com/araujowp/cap-conquest.git](https://github.com/araujowp/cap-conquest.git)
   cd cap-conquest
