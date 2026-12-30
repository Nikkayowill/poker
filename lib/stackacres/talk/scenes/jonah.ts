import type { Scene } from "../types";

/** Jonah's family lost their farm. He finds his way back to animals, by way of Ray's gate. */
export const JONAH_SCENES: readonly Scene[] = [
  {
    opens: "Hey! C'mere. Wanna show ya somethin'. Gimme a sec to say it right.",
    ask: "Take your time",
    beats: [
      {
        say: "See that slick patch? Where the water goes all... smooth. Fish sit right under it. Restin'. Folks cast past it every time.",
        replies: [
          { label: "How'd you learn that?", answer: "Watchin'. I'm real good at watchin'." },
          { label: "I'd have missed it", answer: "Most do! Ain't no shame in it." },
        ],
      },
      { say: "My words come out slow. Always have. Folks get to finishin' 'em for me. Like I'm a... a sentence they're late for.", replies: [{ label: "I'm in no hurry" }] },
      { say: "I know it. That's how come I showed ya the slick patch. Don't go tellin' the others." },
    ],
  },
  {
    opens: "Ya ever smell cut hay and it just... stops ya?",
    ask: "Does it stop you?",
    beats: [
      { say: "Every time. We had a farm. Daddy's, and his daddy's. Forty head and a big red tractor. I was drivin' it at nine.", replies: [{ label: "What happened to it?" }] },
      {
        say: "Men came with papers. Said the land weren't ours the way we figured. Daddy fought it two years. Then there weren't nothin' left to fight with.",
        replies: [
          { label: "I'm sorry, Jonah", answer: "Yeah. Thank ya." },
          { label: "And your dad?", answer: "He... weren't the same after. I don't tell that part." },
        ],
      },
      { say: "River took me in. River don't ask for papers. But I still drive that tractor in my sleep. Every gear." },
    ],
  },
  {
    opens: "I done somethin' dumb. Or I didn't do somethin'. I ain't sure which is dumber.",
    ask: "Tell me about it",
    beats: [
      {
        say: "Walked up to Ray's place. All the way to the gate. Could hear the calves. Stood there a whole hour.",
        replies: [
          { label: "Why not go in?", answer: "That's what I been askin' myself." },
          { label: "What stopped you?", answer: "The smell. Hay and stock. Smelled like home, and home got took." },
        ],
      },
      { say: "What if I ain't no good at it now? What if I get it back and lose it twice? A fella can't lose a thing twice.", replies: [{ label: "Ray would want you" }] },
      { say: "Ya think? ...Huh. Lemme chew on that. I chew slow. But I get there." },
    ],
  },
  {
    opens: "I knocked! On Ray's gate! Well. Ya don't knock a gate. I hollered. Polite-like.",
    ask: "What did Ray say?",
    beats: [
      {
        say: "Said 'Mm. Feed's in the bin.' That's all! Like I'd been comin' ten years!",
        replies: [
          { label: "And the calves?", answer: "Oh, they knew me. Stock knows. One near climbed in my pocket." },
          { label: "How did it feel?", answer: "Like puttin' on my own boots after wearin' somebody else's." },
        ],
      },
      { say: "Ray showed me his way of doin' the feed. Once. Just the once. And I had it.", replies: [{ label: "I'm not surprised" }] },
      { say: "He said I got good hands. Ain't nobody said that since Daddy. Before. I'm goin' back, too. Ya made me brave enough to holler. I won't forget it." },
    ],
  },
];
