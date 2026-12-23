/* ============================================================
   One Piece quote of the day — rotates every day automatically
   ============================================================ */
window.OP_QUOTES = [
  { text: "I'm going to be the Pirate King!", who: "Monkey D. Luffy" },
  { text: "If you don't risk your life, you can't create a future.", who: "Dr. Hiluluk" },
  { text: "I want to live!", who: "Nico Robin" },
  { text: "A man's dream never dies.", who: "Gol D. Roger" },
  { text: "Nothing happened.", who: "Roronoa Zoro" },
  { text: "I'll become the world's greatest swordsman!", who: "Roronoa Zoro" },
  { text: "I'm scared… but I'm not running away!", who: "Tony Tony Chopper" },
  { text: "People's dreams… never end!", who: "Donquixote Doflamingo" },
  { text: "Scars on the back are a man's pride.", who: "One Piece" },
  { text: "The one with the most freedom on the sea is the Pirate King!", who: "Monkey D. Luffy" },
  { text: "Being alone is more painful than getting hurt.", who: "One Piece" },
  { text: "Of course I'm angry! You're my friend!", who: "Monkey D. Luffy" },
  { text: "Someone is going to inherit this era!", who: "Edward Newgate" },
  { text: "The dawn will come!", who: "Pedro" },
  { text: "You're the man who's going to be the Pirate King!", who: "Roronoa Zoro" },
  { text: "Just watch me!", who: "Monkey D. Luffy" },
  { text: "Those who stand at the top determine what's wrong and right.", who: "Donquixote Doflamingo" },
  { text: "My treasure? You can have it! I left everything I have in that place!", who: "Gol D. Roger" },
  { text: "I don't need a reason to help a friend.", who: "Monkey D. Luffy" },
  { text: "I'm not a hero — a hero would share his meat. I'm a pirate!", who: "Monkey D. Luffy" },
  { text: "I'm a brave warrior of the sea!", who: "Usopp" },
  { text: "The One Piece… exists!", who: "The Worst Generation" },
  { text: "If you want to protect everything… you can't protect anything.", who: "One Piece" },
  { text: "Luffy… believe in him. He's my captain!", who: "Roronoa Zoro" },
  { text: "The world is waiting for you to get stronger.", who: "Silvers Rayleigh" },
  { text: "A pirate's life is one of freedom — take it!", who: "One Piece" },
  { text: "I'll never stop until my dream comes true!", who: "Monkey D. Luffy" },
  { text: "Every scar is a story — wear them with pride.", who: "One Piece" }
];

/** Deterministic quote for a given calendar day (changes daily). */
function quoteOfTheDay(date) {
  const d = date || new Date();
  const start = new Date(d.getFullYear(), 0, 0);
  const day = Math.floor((d - start) / 86400000);
  const list = window.OP_QUOTES;
  return list[day % list.length];
}
window.quoteOfTheDay = quoteOfTheDay;
