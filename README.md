# ❄ Snow Day

A holiday bracket showdown for the TV. Everyone joins on their phone, the TV builds a double-elimination bracket, and each match is decided by a spin of the wheel.

## How a game night goes

1. Open the site on the TV. Everyone scans the QR code (or opens the site on their phone and types the 4-letter code) and enters their name.
2. When everyone's in, press **Build the bracket**. Players are shuffled into a double-elimination bracket. Lose twice and you're out. With an odd number of players, someone gets a bye each round (byes are spread around so nobody gets two before everyone has had one).
3. For each match, the two players are announced, then **the wheel spins** to pick the game (it won't land on either of the last two games played).
4. The rules screen explains how to play and how to win. Both players tap **I'm ready** on their phones, then 3-2-1-GO.
5. The winner advances, the loser drops to the Last Chance bracket (or goes home). Last one standing is the Snow Day Champion.

**Gifts:** the moment a player gets their second match win, the TV and their phone pop up "Open your unclaimed mail!" Each player can earn one gift per tournament, and byes don't count as wins. To change how many wins it takes, edit `GIFT_WINS` near the top of `app.js`.

## The nine games

| Game | How it works |
|---|---|
| ❓ General Trivia | 5 questions; tied after 5 → question 6 is a speed round, first right answer wins |
| 🎬 Holiday Movie Trivia | Same format, all holiday movies |
| ✏️ Sketch Off | Both draw the same prompt on their phones (60 seconds); everyone else votes. A tied vote means a 15-second sketch off |
| ⛄ Holiday Hangman | Take turns guessing letters; best of 3 phrases |
| 🔤 Flip Phrase | Letters flip over one at a time; first to type the phrase wins it, first to 2 |
| 🟩 Snow Day Wordle | Same secret holiday/winter word; fewest guesses wins, then fastest time |
| 📏 The Estimator | Guess a length/height/weight; closest wins the point, first to 2 |
| 🌍 Where in the World? | A country lights up on a map; pick its name. 5 maps, then a speed round if tied |
| 💰 The Price Is Right | Bid on an item; closest without going over gets the point, first to 2 |

The host always has **Referee** buttons under each game (press twice to confirm), for a phone that drops out or a call that needs a human.

## Host settings (in the lobby)

- **🏆 Single / Double elimination** — double: lose twice and you're out (about 2 matches per player). Single: lose once and you're out (about half the time). Good for big groups.
- **⚡ Quick mode** — shorter games (3 trivia questions or maps, first to 1 in Estimator, Price Is Right, Flip Phrase and Hangman, 45-second Sketch Off, 2-minute Wordle), and each game's rules page shows only the first time it comes up. It can also be flipped on or off between matches from the bracket screen (it takes effect from the next game).
- **👥 Teams** — for big groups: set teams ahead of time, each team uses one phone and joins with its team name. The lobby and bracket then say "teams".

The lobby shows roughly how many matches and how long the night will take. The host phone gets these buttons too.

## Tips

- If the TV reloads mid-tournament, the bracket is restored and the join code stays the same; phones reconnect on their own.
- To test on one computer, open `index.html?local=1` in one tab (the TV) and the join link in other tabs. No internet needed for that.
- Question banks live in `data.js` — add your own trivia, phrases, words and estimates there.

## Where the questions come from

- **General Trivia** mixes about half live questions from the [Open Trivia Database](https://opentdb.com) (licensed CC BY-SA 4.0) with half from ~190 hand-picked questions in `data.js`. Live questions come only from party-friendly categories (general knowledge, geography, history, animals, science & nature, sports, film, music, TV, art, mythology, books). Computer, gadget, video game, anime and math categories are left out, techy questions are filtered, hard questions are skipped, and a session token stops repeats across game nights. If the internet is down it uses the built-in list.
- **Where in the World?** country outlines are in `geo1.js`–`geo3.js`, from Natural Earth via world-atlas (public domain). About 100 countries can come up, and the wrong answers come from the same part of the world.
- **The Price Is Right** uses ~70 items in `data.js`: launch prices and long-fixed prices (like the $1.50 Costco hot dog), plus everyday household and grocery items priced at Target.com (checked Dec 2026). Target prices change, so re-check those now and then and edit the `a:` numbers.
- **Holiday Movie Trivia** (~125), **Estimator** (~115), Hangman phrases, Flip Phrases, Wordle words and drawing prompts are all built in (`data.js`). The game remembers which ones it has used on that TV and won't repeat any until it has gone through the whole list.
