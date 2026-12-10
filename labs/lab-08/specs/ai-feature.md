What goes in is all expenses loaded into the app (categories and all) and is then summarized into the categories with the most costly expenses (maybe with some sort of chart such as a bar or pie). What comes out from reading that data is a drafted response/suggestion of what can be done to reduce that specific category's expenses. The user then takes that data and applies it to their personal finances to hopefully be more mindful of their spending. When the model is wrong or gives bad advice (i.e. gave advice for the wrong category), the user can input their correction. The app saves each correction and includes it in the prompt next time, which has the same effect for the user as the AI training itself to be more precise.

## Cost

The estimate is about $0.73 a month for a user who runs the feature 20 times a day. For heavy users with many saved corrections, it ranges from $0.73 to about $1.10. Because it's so cheap/cost effective, I do think that it is worth it for my user (though I'm a bit of a hypocrite since the whole point of this app is to get my users to save money).

Measured on 2026-12-10 with `gemini-3.5-flash-lite` at Google's paid rates ($0.30 per 1M input tokens, $2.50 per 1M output tokens). An average call used 674 input and 404 output tokens, about $0.0012 per call. On the free tier it currently costs $0. To measure again, run `scripts/measure-suggestions.mts`.
