import { getCardMaturityBreakdown, listRecentCards } from "../utils/cards.ts";
import { myDecksDue } from "../utils/myDecks.ts";
import {
  getReviewHeatmap,
  getReviewTimeline,
  getStudyStreak,
  getWeakestDecks,
  summarizeTimeline,
} from "../utils/stats.ts";

export default defineEventHandler(() => {
  const timeline = getReviewTimeline("30");

  return {
    due: myDecksDue(),
    cardMaturity: getCardMaturityBreakdown(),
    streakDays: getStudyStreak(),
    recentReviews: summarizeTimeline(timeline),
    timeline,
    heatmap: getReviewHeatmap(),
    weakestDecks: getWeakestDecks(3, 3),
    recentCards: listRecentCards(3),
  };
});
