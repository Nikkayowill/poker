import { below, has, late, stage, type Persona } from "../types";

export const VINCE: Persona = {
  asks: { general: "How's the station?", needs: "Anything need fixing?" },
  hello: {
    first: ["Hey, kid. Vince. I check smoke alarms. Yours is next.", "You the new farmer? Good. Don't stand under that sign."],
    regular: ["Hey, kid.", "Farmer. Your chimney clean?", "Yeah? What do you need?", "Oh, it's you. Good.", { say: "It's late, kid. Stove off? Good. Get some sleep.", when: late }],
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
    { say: "Station's a mess. Get the Market fixed and we can start on it.", when: below("grocery", 1) },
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
  friend: {
    hello: ["Hey, kid. Glad it's you.", "There's my favourite fire hazard. How are you?"],
    close: ["Kid. Sit down. You eat yet?"],
    home: ["You're back in one piece. Good. Don't do that to me again."],
    story: ["I don't worry about many people. You're on the list. Sorry. That's how it works."],
  },
  thanks: {
    loved: ["Now you're talking. Thanks, kid. Really.", "You know the way to an old man's heart. It's this."],
    liked: ["That'll come in handy. Good thinking, kid."],
    neutral: ["Huh. Thanks, kid. Next time, think meat pie."],
    already: "You got me something already today. Save it. Tomorrow, kid.",
  },
  bye: ["Alright. Go check your alarms.", "Back to work.", "Stay safe, kid.", "Get outta here. Kidding. Bye."],
};
