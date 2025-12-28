# TTB Label Compliance Verification App

This application allows users to upload images of beverage labels and check their compliance with [TTB labeling requirements](https://www.ttb.gov/regulated-commodities/labeling/labeling-resources). Images are analyzed using the Google Generative AI API and government warning text is extracted and verified against TTB standards. Users can upload single or multiple images for batch processing.

The deployed app can be found [here](https://ttb-label-app.pages.dev/).

## Setup & Usage

After cloning the repository, run the following commands to set up the project:

```bash
npm i
npm run dev
```

Note that you will need to provide your own Google AI [API key](https://aistudio.google.com/app/apikey) in order to use the image-analysis functionality. Create a `.env` file at the project root with the following content:

```
VITE_API_KEY=your_api_key_here
```

## Design Decisions

- **Image Analysis**: After testing different approaches for analyzing the label images, I found that the Google Generative AI API (using Gemma-3-27B) provided accurate results with relatively fast performance (<5 seconds per image). I also tested an evaluation pipeline that relied more heavily on text extraction via OCR -- while this approach had a higher analysis speed, it performed poorly on lower-quality images and labels with more complex graphics (eg. where the Brand Name was shown via a logo instead of text). I ultimately chose to switch to a generative AI approach to image analysis with a focus on minimizing runtime, and the Gemma-3-27B model provided a good balance of speed and accuracy during testing.

- **Government Warning Text Verification**: One aspect of the image analysis that was particularly challenging was verifying the styling and spelling of the government warning text. Gemma-3-27B performed well at identifying the presence of warning text, but often let labels with non TTB-compliant warnings (such as the Canadian government warning) pass as compliant. To address this, I implemented an additional verification step that performs a Levenshtein string comparison between the extracted warning text and the official TTB warning text; if any discepancies are found, the label is marked as non-compliant. This additional step improved the accuracy on bottles with non-compliant warnings without impacting performance or runtime.

- **Multi-Image Upload**: Since the TTB often handles batches of multiple labels for review, the Multi-Image mode (accessible via the toggle at the top of the page) allows for uploading and analyzing multiple images at once. Since each image is processed individually, the app can handle a wide variety of image counts and sizes without significant performance degradation.

## Tools Used

- I used [Vite](https://vite.dev/) with React and TypeScript since I'm comfortable with these tools and they allow for fairly straightforward image uploading and state management. TypeScript helped to catch potential errors during development.
- I used [Tailwind](https://tailwindcss.com/) for quick styling within the TSX files

## Assumptions

- The app assumes that users will upload images directly from their local device -- future integration with the TTB's workflow would likely require some connection to internal systems/databases
- I assumed that the Google Generative AI API would be accessible/not blocked within the TTB's network environment. It may be necessary to slightly rework the API calls using an internal tool like [USAI](https://www.usai.gov/) if the API is not accessible.
