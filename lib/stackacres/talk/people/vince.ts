import { below, has, stage, type Persona } from "../types";

/** Vince: volunteer firefighter and safety inspector. Gruff, dry blue-collar humor, checks every smoke alarm. */
export const VINCE: Persona = {
  asks: { general: "How's the station?", needs: "Anything need fixing?" },
  hello: {
    first: ["Hey, kid. Vince. I check smoke alarms. Yours is next.", "You the new farmer? Good. Don't stand under that sign."],
    regular: ["Hey, kid.", "Farmer. Your chimney clean?", "Yeah? What do you need?", "Oh, it's you. Good."],
    again: ["Back again. Something wrong with the alarm?", "Twice in a day. Kid, you're checking up on me."],
    away: ["Been a few days. Hope nothing's on fire.", "There you are. I was about to come check on you."],
  },
  general: [
    "Check your smoke alarms. Monthly. I'll know.",
    "Ray and I talk engines. Mostly we just nod.",
    "Dev knows his tools. Good man.",
    "A meat pie fixes most moods.",
    "Firewood stacked tidy is firewood that's safe.",
    "I'm on call. Always. Don't mind it.",
  ],
  needs: [
    { say: "Is that wood? Good. A cord of dry wood can save a winter.", when: has("wood") },
    { say: "Meat pie? Venison stew? You know the way to my heart.", when: has("meat_pie", "venison_stew", "pot_pie") },
    { say: "Station's a mess. Get the grocery fixed and we can start on it.", when: below("safety", 1) },
    { say: "The station's running. Smoke alarms are in every shelter bed.", when: stage("safety", 1) },
    "Repairs need wood and stone. Lots of it. Start chopping.",
    "Fix up the shelter right and the whole town follows. Trust me.",
  ],
  story: [
    "Lost a house to bad wiring once. Never again, not for anybody.",
    "Woodstove needs a clear pipe. Ten minutes saves a house.",
    { say: "I take the safety stuff seriously. Because I know how fast it goes.", minTalks: 3 },
    { say: "Beara spotted a cracked beam before I did. Sharp kid.", minTalks: 5 },
    { say: "You and Ray and Dev. You're the closest thing to family I've got now.", minTalks: 8 },
  ],
  gift: ["For me? Kid, you didn't have to. Fine, show me.", "Hm. Let's see it."],
  bye: ["Alright. Go check your alarms.", "Back to work.", "Stay safe, kid.", "Get outta here. Kidding. Bye."],
};
