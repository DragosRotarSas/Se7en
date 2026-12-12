// Adds the feedback texts to messages/en.json and messages/ro.json, keeping everything else.
// Run once from the project root: node add-feedback-messages.mjs
import { readFileSync, writeFileSync } from "node:fs";

const texts = {
  ro: {
    feedbackTitle: "Cum ți s-a părut {title}?",
    feedbackCardTitle: "Părerea ta",
    feedbackIntro: "Opțional, durează câteva secunde și ne ajută să facem evenimente mai bune.",
    feedbackRating: "Notă",
    feedbackStars: "{count, plural, one {# stea} few {# stele} other {# de stele}}",
    feedbackComment: "Comentariu (opțional)",
    feedbackPlaceholder: "Ce ți-a plăcut? Ce am putea face mai bine?",
    feedbackSend: "Trimite",
    feedbackUpdate: "Actualizează",
    feedbackLater: "Nu acum",
    feedbackThanks: "Mulțumim!",
    feedbackThanksText: "Părerea ta a fost salvată. O poți schimba oricând de pe pagina evenimentului.",
    errors: { feedbackClosed: "Nu mai poți lăsa o părere pentru acest eveniment." },
  },
  en: {
    feedbackTitle: "What did you think of {title}?",
    feedbackCardTitle: "Your feedback",
    feedbackIntro: "Optional, takes a few seconds and helps us make better events.",
    feedbackRating: "Rating",
    feedbackStars: "{count, plural, one {# star} other {# stars}}",
    feedbackComment: "Comment (optional)",
    feedbackPlaceholder: "What did you like? What could we do better?",
    feedbackSend: "Send",
    feedbackUpdate: "Update",
    feedbackLater: "Not now",
    feedbackThanks: "Thank you!",
    feedbackThanksText: "Your feedback was saved. You can change it any time from the event page.",
    errors: { feedbackClosed: "Feedback for this event is closed." },
  },
};

for (const [locale, add] of Object.entries(texts)) {
  const path = `messages/${locale}.json`;
  const messages = JSON.parse(readFileSync(path, "utf8"));
  const { errors, ...rest } = add;
  Object.assign(messages, rest);
  messages.errors = { ...messages.errors, ...errors };
  writeFileSync(path, JSON.stringify(messages, null, 2) + "\n");
  console.log("Updated " + path);
}
