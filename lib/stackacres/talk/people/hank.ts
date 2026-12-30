import { has, hasRibbon, keeps, landlord, late, morning, rainy, stage, type Persona } from "../types";

/** Hank buys and sells livestock. */
export const HANK: Persona = {
  asks: { general: "How's trade?", needs: "Any advice on stock?" },
  hello: {
    first: ["Hank. Livestock. If it's got four legs and an opinion, I've sold it."],
    regular: ["Farmer. How's the herd?", "There you are. Walk and talk, I've got a pig loose somewhere.", "Good to see you. Boots clean? Shame.", { say: "Morning. Animals have been up for hours. So have I.", when: morning }, { say: "Rain. The pigs are thrilled. Nobody else is.", when: rainy }, { say: "Late, this. I should be in bed. So should you.", when: late }],
    again: ["Twice in one day. I've closed deals with less.", "Back again. I hadn't even sat down."],
    away: ["Been a while. I was about to sell your spot at the rail.", "There you are. Herd all right? You all right?"],
  },
  general: [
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
  gatherings: {
    planting: "Lambs and calves coming. Busy weeks ahead. I'm eating while I can.",
    river: "Even the cattle are standing in the shallows. Smartest animals I know.",
    harvest: "Not a thing to sell at this table, and I'm happy. Don't tell my customers.",
    longnight: "Stock's all in and bedded. First time in a month I've stood still.",
  },
  bye: ["Right. I've a pig to find.", "Mind the gate.", "Good doing business. Or not doing it.", "See you at the rail."],
};
