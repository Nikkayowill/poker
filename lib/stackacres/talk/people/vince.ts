import { below, has, hasDog, heard, landlord, late, news, stage, type Persona } from "../types";

export const VINCE: Persona = {
  asks: { general: "How's the station?", needs: "Anything need fixing?" },
  hello: {
    first: ["Hey, kid. Vince. I check smoke alarms. Yours is next.", "You the new farmer? Good. Don't stand under that sign."],
    regular: ["Hey, kid.", "Farmer. Your chimney clean?", "Yeah? What do you need?", "Oh, it's you. Good.", { say: "It's late, kid. Stove off? Good. Get some sleep.", when: late }],
    again: ["Back again. Something wrong with the alarm?", "Twice in a day. Kid, you're checking up on me."],
    away: ["Been a few days. Hope nothing's on fire.", "There you are. I was about to come check on you."],
  },
  general: [
    { say: "Mended Hugo's bench. Found some letters under the seat. I left them exactly where they were.", when: news("hugo", 5, 0) },
    { say: "Went to mend Hugo's bench. Took my tools home again. Some things aren't broken.", when: news("hugo", 4, 1) },
    { say: "I do my alarm round on foot now, before lunch. Forty doors. You'd be surprised how many have biscuits.", when: heard("vince", 4) },
    { say: "Heard you've a dog on the place. Good. Best alarm there is. Don't tell my smoke alarms.", when: hasDog },
    { say: "So you're my landlord, kid. I checked the wiring before you bought it. You're welcome.", when: landlord },
    { say: "Second round's done at the station. Proper racks for the hoses. I may have teared up. Don't tell Dev.", when: stage("safety", 2) },
    { say: "Station's finished, kid. Top to bottom. First time in my life there's nothing on my repair list.", when: stage("safety", 3) },
    "Check your smoke alarms. Monthly. I'll know.",
    "Ray and I talk engines. Mostly we just nod.",
    "Dev knows his tools. Good man.",
    "A meat pie fixes most moods.",
    "Firewood stacked tidy is firewood that's safe.",
    "I'm on call. Always. Don't mind it.",
    { say: "Forty homes. Forty working alarms. Say that out loud, it's nice.", when: heard("vince", 4) },
    { say: "Slept till seven. Seven! Felt like somebody else.", when: heard("vince", 4) },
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
  recalls: {
    loved: "Still thinking about {gift}, kid. Best shift I ever worked.",
    first: "First thing you ever gave me was {gift}. I checked it for loose wires. Habit.",
  },
  repairs: {
    safety: "You paid for {round} at the station, kid. I don't say thanks much. Thanks.",
  },
  visit: {
    call: "Kid! Vince, at your gate. Came to look at your chimney. And you. Mostly the chimney.",
    hello: ["Not bad. Woodpile's a sensible distance from the house. Somebody raised you right.", { say: "That your wood? Dry? Stacked off the ground? Good kid.", when: has("wood") }],
  },
  gatherings: {
    planting: "I checked the hall stove was off. Now I can eat. Happy planting, kid.",
    river: "Hot, dry, and somebody's lit a fryer. I'm standing right next to it. Relax.",
    harvest: "Candles on every table. I checked each one. Twice. Enjoy your supper, kid.",
    longnight: "I checked every lamp on the square. Twice. Go and warm up, kid.",
  },
  bye: ["Alright. Go check your alarms.", "Back to work.", "Stay safe, kid.", "Get outta here. Kidding. Bye."],
};
