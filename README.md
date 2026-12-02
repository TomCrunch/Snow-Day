# ❄ Snow Day

A holiday bracket showdown for the TV. Everyone joins on their phone, the TV builds a double-elimination bracket, and each match is decided by a spin of the wheel.

## How a game night goes

1. Open the site on the TV. Everyone scans the QR code (or opens the site on their phone and types the 4-letter code) and enters their name.
2. When everyone's in, press **Build the bracket**. Players are shuffled into a double-elimination bracket. Lose twice and you're out. With an odd number of players, someone gets a bye each round (byes are spread around so nobody gets two before everyone has had one).
3. For each match, the two players are announced, then **the wheel spins** to pick the game (it won't land on either of the last two games played).
4. The rules screen explains how to play and how to win. Both players tap **I'm ready** on their phones, then 3-2-1-GO.
5. The winner advances, the loser drops to the Last Chance bracket (or goes home). Last one standing is the Snow Day Champion.

## The seven games

| Game | How it works |
|---|---|
| ❓ General Trivia | 5 questions; tied after 5 → question 6 is a speed round, first right answer wins |
| 🎬 Holiday Movie Trivia | Same format, all holiday movies |
| ✏️ Sketch Off | Both draw the same prompt on their phones; everyone else votes |
| ⛄ Holiday Hangman | Take turns guessing letters; solve the phrase to win |
| 🔤 Flip Phrase | Letters flip over one at a time; first to type the phrase wins it, first to 2 |
| 🟩 Snow Day Wordle | Same secret word; fewest guesses wins, then fastest time |
| 📏 The Estimator | Guess a length/height/weight; closest wins the point, first to 2 |

The host always has **Referee** buttons under each game (press twice to confirm), for a phone that drops out or a call that needs a human.

## Tips

- If the TV reloads mid-tournament, the bracket is restored and the join code stays the same; phones reconnect on their own.
- To test on one computer, open `index.html?local=1` in one tab (the TV) and the join link in other tabs. No internet needed for that.
- Question banks live in `data.js` — add your own trivia, phrases, words and estimates there.

## Where the questions come from

- **General Trivia** pulls live from the [Open Trivia Database](https://opentdb.com) (free, a few thousand questions, licensed CC BY-SA 4.0). Hard questions are skipped, and a session token stops repeats across game nights. If the internet is down it falls back to the ~100 built-in questions in `data.js`.
- **Holiday Movie Trivia** (~125), **Estimator** (~115), Hangman phrases, Flip Phrases, Wordle words and drawing prompts are all built in (`data.js`). The game remembers which ones it has used on that TV and won't repeat any until it has gone through the whole list.
