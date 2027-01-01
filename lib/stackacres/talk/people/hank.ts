import { has, hasRibbon, keeps, landlord, late, matterAt, morning, not, rainy, stage, type Persona } from "../types";

/** Hank buys and sells livestock. */
export const HANK: Persona = {
  asks: { general: "How's trade?", needs: "Any advice on stock?" },
  hello: {
    first: ["Hank. Livestock. If it's got four legs and an opinion, I've sold it."],
    regular: ["Farmer. How's the herd?", { say: "There you are. Walk and talk, I've got a pig loose somewhere.", when: not(matterAt(4)) }, "Good to see you. Boots clean? Shame.", { say: "Morning. Animals have been up for hours. So have I.", when: morning }, { say: "Rain. The pigs are thrilled. Nobody else is.", when: rainy }, { say: "Late, this. I should be in bed. So should you.", when: late }],
    again: ["Twice in one day. I've closed deals with less.", "Back again. I hadn't even sat down."],
    away: ["Been a while. I was about to sell your spot at the rail.", "There you are. Herd all right? You all right?"],
  },
  general: [
    { say: "Ever seen a goat back out of a jacket? I have. It was my jacket.", when: (c) => c.talks >= 20 },
    { say: "I keep a stool in the barn for the kids who come to see the calves.", when: (c) => c.talks >= 40 },
    { say: "Had a fella come by with his little girl. Used to lift him up to see over that same gate.", when: (c) => c.talks >= 60 },
    "How's {animal} keeping? Say Hank was asking. I never forget an animal.",
    { say: "How are the cattle doing? {cows} out at your place now, I hear. I keep count of every farm in the valley.", when: keeps("cow") },
    "You called one {yours}? Good. Stock you've named yourself gets looked after better. I've seen it a hundred times.",
    { say: "A ribbon at the fair for {ribbon}! I've told every buyer in the valley that I know you.", when: hasRibbon },
    "I heard {lost} went up to Ray's high meadow. Good. That one earned the grass. I can tell by the look of the rest.",
    { say: "You're my landlord now? Ha! I've sold stock to tougher. Rent'll be on time. Usually.", when: landlord },
    "A calm animal is worth two loud ones.",
    "I talk fast. It's the trade. Ask me to slow down, I won't mind.",
    "Never name a steer on market day. Learned that one the hard way.",
    "Gus weighs grain, I weigh hogs. We argue about whose scale is right.",
    "Best judge of a cow is another cow.",
    { say: "I walk home past the station now it's open. Feels better than the dark did.", when: stage("safety", 1) },
    { say: "Got a ewe at the barn that'll come right up if you whistle. Two short, one long.", minTalks: 2 },
    { say: "That ewe knows my whistle even when I'm hoarse. Had a long sale yesterday.", minTalks: 4 },
    { say: "Hear that? Somebody's doing my sheep whistle. Bet you a penny it's Felix.", minTalks: 7 },
  ],
  needs: [
    { say: "Cattle feed? Somebody's planning ahead. Good.", when: has("cattle_feed") },
    "Feed them on time. A hungry pig keeps a grudge.",
    "Go and stand with your animals. Five minutes. You'll learn more than I could tell you.",
    "Don't rush a young one. Weight comes when it comes.",
  ],
  story: [
    "My grandad could guess a steer to the pound. I'm still ten out.",
    "I had a sheep follow me to school once. Then to church. Then everywhere.",
    { say: "People think it's a hard trade. It is. You have to like them, or you shouldn't do it.", minTalks: 3 },
    { say: "You treat your animals right. I notice that before I notice anything else about a person.", minTalks: 6 },
  ],
  matter: {
    before: [
      "That loose pig of mine? Third week now. She's not lost. She's winning.",
      "Found her bed. Under the bridge, dry as a bone, straw and all. That's MY straw. She's been robbing me.",
    ],
    asks: "I could fetch the pig in tonight while she's asleep. Or leave the gate open and see if she comes. What would you do with her?",
    advice: [
      {
        label: "Fetch her in",
        answer: "Right. Me, a sack and my dignity. I'll need two of those.",
        after: [
          "Got her! Took four of us! Rhea wrote it up as an arrest!",
          "The pig's off her feed, so I've been sitting with her of an evening. We talk. She's got views.",
        ],
        since: "That pig's not for sale. I've had offers. I tell them she's staff.",
      },
      {
        label: "Leave the gate open",
        answer: "An open gate, for a pig. My grandad's spinning. All right.",
        after: [
          "She walked in on her own, bold as you like. Ate, had a look round, walked out again.",
          "She's back every night by dark now. Gate's never shut. Turns out she only wanted asking.",
        ],
        since: "The pig comes and goes. Folk keep bringing her back to me. I tell them she's not lost, she's commuting.",
      },
    ],
  },
  known: {
    hello: ["There's the one I was after! No reason. Just like seeing you.", "Farmer! I told a buyer about you this morning. All good. Mostly true.", "You're a sight better than who I thought you were. Thought you were a goat."],
    home: "Well, I'll be. I had half the valley asking where you'd got to. I said you'd be back. I had money on it.",
  },
  gatherings: {
    planting: "Lambs and calves coming. Busy weeks ahead. I'm eating while I can.",
    river: "Even the cattle are standing in the shallows. Smartest animals I know.",
    harvest: "Not a thing to sell at this table, and I'm happy. Don't tell my customers.",
    longnight: "Stock's all in and bedded. First time in a month I've stood still.",
  },
  bye: [{ say: "Right. I've a pig to find.", when: not(matterAt(4)) }, "Mind the gate.", "Good doing business. Or not doing it.", "See you at the rail."],
};
