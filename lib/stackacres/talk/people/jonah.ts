import { sold } from "../sold";
import { evening, has, heard, keeps, landed, late, morning, news, not, rainy, stage, type Persona } from "../types";

export const JONAH: Persona = {
  asks: { general: "Catching anything?", needs: "Need a hand?" },
  hello: {
    first: ["Well hey there, partner! Name's Jonah. I fish. That's... that's about it!", "Howdy! You the new farmer? Ain't you a sight!"],
    regular: [
      "Hey! Uh... hey! Good to see ya.", "Partner! Pull up a dock plank.", "Well hey there!", { say: "Mornin'! Fish are up early, and so am I!", when: morning },
      { say: "Psst. Hear that splash? Been tryin' to get a look at him all night.", when: late },
    ],
    again: [
      "Back again! Ya miss me that bad?", "Well lookit that. Twice in a day!",
      { say: "There ya are. I was just windin' in.", when: late },
    ],
    away: ["Where ya been, partner? River's been lonesome.", "There ya are! I was fixin' to send a search party. A real small one."],
  },
  general: [
    { say: "You ever get a bite right when you've got both hands full of lunch?", when: (c) => c.talks >= 20 },
    { say: "I tie better knots when nobody's looking. Mind turning round a second?", when: (c) => c.talks >= 40 },
    { say: "I'd show you where I caught my biggest one. Truth is, it was right here.", when: (c) => c.talks >= 60 },
    { say: "Somebody's throwin' biscuits off the barges now! I caught one! Best fishin' I ever done!", when: news("tilly", 5, 0) },
    { say: "Seen your {sold} on ice at Iris's. Good clean catch. I told everybody I know ya.", when: sold("fish") },
    { say: "Ya got {hens} now? I like hens. They don't judge a fella.", when: keeps("hen") },
    "Heard ya landed {afish}. {cm} centimetres! That's a real fish! I'm proud of ya!",
    { say: "{kinds} kinds of fish, they say ya landed. There's folks lived here all their lives ain't done that.", when: landed(5) },
    { say: "I ran for Yusuf faster'n I ever ran in my life. Didn't have no time to be slow.", when: heard("yusuf", 4) },
    { say: "Calves know me now, up at Ray's. One follows me like a dog. I call him Radish.", when: heard("jonah", 4) },
    "River don't care who you are. That's why I like it.",
    "Caught one so big it near caught me back.",
    "Yusuf's pepper fish made me cry. Good cryin'.",
    "Folks think I'm slow. I just like gettin' it right.",
    "Ray says I'm a fast learner. Slow talker, fast learner.",
    "Bruno swings by the quay. We don't say much. Best kind of company.",
    { say: "They serve my catfish at the shelter! At a real table and everything!", when: stage("shelter", 1) },
    { say: "Kito let me try the gym. I pulled somethin'. Worth it.", when: stage("gym", 1) },
    { say: "Had a bite while I was peelin' my egg. Got yolk all over the reel.", when: morning },
    { say: "Hard to tell a nibble in this rain. I keep a finger on the line.", when: rainy },
    { say: "Just the one bluegill. I let it go. Had a belly full of eggs.", when: evening },
    { say: "That calf I call Radish got hold of my shirt today. Had to walk backwards to the feed bin.", when: heard("jonah", 4) },
  ],
  needs: [
    { say: "Is that corn? Save me an ear. Save your radishes for bait.", when: has("corn") },
    { say: "Now THAT is a fine lookin' fish fry!", when: has("fish_fry") },
    "Fish fry and chowder go to the shelter off the Supply Board!",
    "Catch 'em, cook 'em, send 'em to the shelter. Easy as pie.",
    "Catfish stew counts too. Folks at the shelter love it.",
    "Bluegill up top, trout in the middle, catfish on the bottom. I wrote it down in your Fish Log.",
  ],
  story: [
    "Grew up on my daddy's farm. I can still drive a tractor in my sleep.",
    "Dad used to leave a row of radishes just for the dock. Now I do it too.",
    "Trout's like a mule. Gotta be patient or it won't budge.",
    { say: "Wasn't easy after we lost the farm. But the river took me in.", minTalks: 3 },
    { say: "You take time to show me stuff. Most don't. That means a lot.", minTalks: 5 },
    { say: "Someday I wanna help Ray with the animals. I'd be real good at it.", when: not(heard("jonah", 3)), minTalks: 8 },
  ],
  gift: ["For me?! Well I'll be! Lemme see!", "Aw, shucks. You shouldn't have! ...Lemme look."],
  friend: {
    hello: ["Hey, it's my buddy! I saved ya a spot on the dock.", "Partner! I told the river you'd be by."],
    close: ["There's my best pal! Fish can wait a minute.", "I, uh. Hang on. Words are comin'. There. You're my best friend. Got it out."],
    home: ["You're home! I told 'em you'd come back. I told everybody."],
    story: ["Never had a fishin' buddy before. Not one that came back the next day.", "Takes me a second to get my words lined up. You always wait. Most folks finish 'em for me."],
  },
  thanks: {
    loved: ["Aw, that's my favourite! How'd ya know?!", "Well I'll be! I'm eatin' this right here on the dock!"],
    liked: ["Hey, thanks! That'll do real nice."],
    neutral: ["Well, thank ya kindly! Ain't no fish fry, but it's the thought!"],
    already: "Ya already gave me one today! You keep that. See me tomorrow!",
  },
  recalls: {
    loved: "I told the fish about {gift}. They were jealous. Well. Nervous.",
    first: "First thing you ever gave me was {gift}. I'd had a rough week. You didn't know that.",
  },
  repairs: {
    shelter: "You paid for {round} on the shelter! Folks been talkin' about it all down the quay! I told 'em I know ya.",
  },
  visit: {
    call: "Hey! It's Jonah, at your gate! I come up the road to see ya! Took me a while. I looked at everything!",
    hello: [
      "Smells like a real farm out here. I ain't smelled that in... a good while. It's a good smell.", { say: "Them your eggs? Laid right here? Well, I'll be. Hens know a good place.", when: has("eggs") }, "Is that {animal} over there? Can I say hi? I'm good with stock. Ask anybody.",
      { say: "Reckon I got time to eat my lunch here? I like watchin' ya work.", when: (c) => c.hour >= 12 },
    ],
  },
  gatherings: {
    planting: "Daddy always said plant when the frogs start up. They started! I heard 'em!",
    river: "RIVER DAY! It's my day! I been up since four showin' folks the good spots!",
    harvest: "Whole town eatin' together! I brung fish! Well. I brung A fish. It's a big 'un!",
    longnight: "River's froze at the edges! Come spring them fish'll be hungry. So'll I!",
  },
  bye: ["Well, fish ain't gonna catch themselves!", "See ya 'round, partner!", "Gotta git. River's callin'.", "You come fishin' sometime, hear?"],
};
