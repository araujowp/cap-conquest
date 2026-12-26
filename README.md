# cap-conquest

Online 2D multiplayer territory capture game ("jogo dos pontinhos") on a **7×9** dot grid, built with React, Vite, TypeScript, and Supabase.

## Features
- Real-time 2-player online matches across separate devices
- Dark-mode responsive interface (mobile-first and desktop)
- Server-processed matchmaking queue (1-second interval)
- Server-tracked chess-clock timer with 60 seconds per player and automatic timeout loss

## Game Rules
- **Board:** 7×9 rectangular dot grid with generous margins and touch-friendly spacing.
- **Connections:** Horizontal and vertical lines between adjacent dots only (no diagonals).
- **Closing Areas:** Any closed shape is accepted. Closing an area passes the turn to the opponent, blocks internal dots, and leaves only external border connections available.
- **Winning Condition:**
  1. Largest single captured area
  2. Tie-breaker: largest total captured area
  3. If both are equal, the match ends in a draw
- **Game Clock:** Each player starts with 60 seconds for the entire match. Only the active player's clock decreases. A valid move switches the active clock and preserves each player's remaining time. When a clock reaches `00:00`, that player loses automatically. The server remains authoritative during disconnections.

## Tech Stack
- **Frontend:** React, Vite, TypeScript (strict mode)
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
