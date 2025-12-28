import { useState, type ChangeEvent } from "react";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { distance } from "fastest-levenshtein";

interface ComplianceResult {
  brandName: string;
  classType: string;
  alcoholContent: string;
  netContents: string;
  nameLocation: string;
  healthWarning: string;
  isCompliant: boolean;
}

interface LabelItem {
  id: string;
  file: File;
  preview: string;
  status: "pending" | "processing" | "completed" | "error";
  result?: ComplianceResult;
}

const API_KEY = (import.meta.env.VITE_API_KEY as string) ?? "";
if (!API_KEY) {
  console.warn(
    "An API Key was not found. Set the VITE_API_KEY variable to a Google Generative AI API key in a .env file at the project root."
  );
}

function App() {
  const [isMultiMode, setIsMultiMode] = useState(false);
  const [labels, setLabels] = useState<LabelItem[]>([]);
  const [isGlobalLoading, setIsGlobalLoading] = useState(false);

  const genAI = new GoogleGenerativeAI(API_KEY);
  const model = genAI.getGenerativeModel({ model: "gemma-3-27b-it" });

  // Handing image upload functionality for both single and batch modes
  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const selectedFiles = Array.from(e.target.files);
      const newEntries = selectedFiles.map((file) => ({
        id: Math.random().toString(36).slice(2, 9),
        file,
        preview: URL.createObjectURL(file),
        status: "pending" as const,
      }));

      setLabels((prev) =>
        isMultiMode ? [...prev, ...newEntries] : [newEntries[0]]
      );
    }
  };

  const TTB_VERBATIM_WARNING =
    "GOVERNMENT WARNING: (1) According to the Surgeon General, women should not drink alcoholic beverages during pregnancy because of the risk of birth defects. (2) Consumption of alcoholic beverages impairs your ability to drive a car or operate machinery, and may cause health problems.";

  // Analyze a single label image for TTB compliance
  const analyzeLabel = async (item: LabelItem) => {
    const base64 = await new Promise<string>((res) => {
      const r = new FileReader();
      r.onload = () => res((r.result as string).split(",")[1]);
      r.readAsDataURL(item.file);
    });

    const prompt = `Analyze this alcohol label for TTB compliance, which requires the following:
    1. Brand Name
    2. Class / Type of Alcohol
    3. Alcohol Content (ABV)
    4. Net Contents (Volume)
    5. Name/Location of Bottler or Importer
    6. Health Warning Statement starting with and including "GOVERNMENT WARNING:" (case-sensitive)
    For any missing information, return the string "Missing".
    
    Return ONLY JSON: 
    { "brandName": "string", "classType": "string", "alcoholContent": "string", 
      "netContents": "string", "nameLocation": "string", "healthWarning": "string", "isCompliant": boolean }`;

    const result = await model.generateContent([
      { inlineData: { data: base64, mimeType: item.file.type } },
      prompt,
    ]);
    return JSON.parse(result.response.text().replace(/```json|```/g, ""));
  };

  const runAnalysis = async () => {
    setIsGlobalLoading(true);
    const updatedLabels = [...labels];

    for (let i = 0; i < updatedLabels.length; i++) {
      if (updatedLabels[i].status === "completed") continue;

      try {
        setLabels((prev) =>
          prev.map((l, idx) => (idx === i ? { ...l, status: "processing" } : l))
        );
        const res = await analyzeLabel(updatedLabels[i]);
        // Evaluate health warning similarity
        if (res.healthWarning && res.healthWarning !== "Missing") {
          // Calculate health warning similarity
          const similarity =
            1 -
            distance(
              res.healthWarning.substring(0, 19) +
                res.healthWarning.substring(19).toUpperCase(),
              TTB_VERBATIM_WARNING.toUpperCase()
            ) /
              Math.max(res.healthWarning.length, TTB_VERBATIM_WARNING.length);
          if (similarity < 0.95) {
            res.isCompliant = false;
            res.healthWarning = "Does not match standard text";
          } else {
            res.healthWarning = "Correct";
          }
        }
        setLabels((prev) =>
          prev.map((l, idx) =>
            idx === i ? { ...l, status: "completed", result: res } : l
          )
        );
      } catch (e: unknown) {
        console.error("Error analyzing label:", e);
        setLabels((prev) =>
          prev.map((l, idx) => (idx === i ? { ...l, status: "error" } : l))
        );
      }
    }
    setIsGlobalLoading(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 p-4 md:p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-10">
          <div className="flex items-center gap-4">
            <img src="/ttb.png" alt="TTB Logo" className="h-20 w-auto" />
            <h1 className="text-2xl font-black tracking-tight text-slate-900">
              TTB Label Compliance Verification
            </h1>
          </div>

          <div className="flex items-center bg-white p-1 rounded-xl border border-slate-200 shadow-sm w-fit">
            <button
              onClick={() => {
                setIsMultiMode(false);
                setLabels([]);
              }}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                !isMultiMode
                  ? "bg-blue-700 text-white shadow-md"
                  : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              Single Image
            </button>
            <button
              onClick={() => {
                setIsMultiMode(true);
                setLabels([]);
              }}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                isMultiMode
                  ? "bg-blue-700 text-white shadow-md"
                  : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              Multi-Image
            </button>
          </div>
        </header>

        {/* Action Bar */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm mb-8 flex items-center justify-between flex-wrap gap-4">
          <label className="flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer transition-colors group">
            <span className="text-sm font-bold text-slate-700">
              {isMultiMode ? "Upload Label Images" : "Upload Label Image"}
            </span>
            <input
              type="file"
              multiple={isMultiMode}
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>

          <button
            onClick={runAnalysis}
            disabled={labels.length === 0 || isGlobalLoading}
            className="px-4 py-2 bg-blue-700 text-white font-bold rounded-xl shadow-lg shadow-indigo-100 disabled:bg-slate-300 hover:bg-blue-800 transition-all"
          >
            {isGlobalLoading ? "Processing..." : "Run Analysis"}
          </button>
        </div>

        {/* Display Area */}
        {labels.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center border-2 border-dashed border-slate-200 rounded-3xl text-slate-400">
            <p className="font-medium">No label images uploaded</p>
            <p className="text-s">Click the button above to upload images</p>
          </div>
        ) : (
          <div
            className={
              isMultiMode
                ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
                : "max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2"
            }
          >
            {labels.map((item) => (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col"
              >
                <div
                  className={`h-48 bg-slate-100 relative ${
                    !isMultiMode && "md:h-full"
                  }`}
                >
                  <img
                    src={item.preview}
                    className="w-full h-full object-contain p-4"
                    alt="Preview"
                  />
                  {item.status === "processing" && (
                    <div className="absolute inset-0 bg-white/60 backdrop-blur-xs flex items-center justify-center">
                      <div className="w-6 h-6 border-3 border-blue-700 border-t-transparent rounded-full animate-spin" />
                    </div>
                  )}
                </div>

                <div className="p-6 flex-1 border-t border-slate-50">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest truncate max-w-80">
                      {item.file.name}
                    </h3>
                    {item.status === "completed" && (
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                          item.result?.isCompliant
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {item.result?.isCompliant
                          ? "COMPLIANT"
                          : "NON-COMPLIANT"}
                      </span>
                    )}
                  </div>

                  {item.result ? (
                    <div className="space-y-3">
                      <LabelData
                        label="Brand Name"
                        value={item.result.brandName}
                      />
                      <LabelData
                        label="Class / Type"
                        value={item.result.classType}
                      />
                      <LabelData
                        label="Alcohol %"
                        value={item.result.alcoholContent}
                      />
                      <LabelData
                        label="Volume"
                        value={item.result.netContents}
                      />
                      <LabelData
                        label="Producer Name/Location"
                        value={item.result.nameLocation}
                      />
                      <LabelData
                        label="Health Warning"
                        value={item.result.healthWarning}
                      />
                    </div>
                  ) : (
                    <div className="py-10 text-center text-slate-300 italic text-sm">
                      Ready for analysis
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function LabelData({ label, value }: { label: string; value: string }) {
  const isMissing = value === "Missing";
  const isIncorrect = value === "Does not match standard text";

  return (
    <div className="flex justify-between items-center gap-2">
      <span className="text-[11px] font-semibold text-slate-400">{label}</span>
      <span
        className={`text-xs font-bold truncate ${
          isMissing
            ? "text-red-700"
            : isIncorrect
            ? "text-orange-400"
            : "text-slate-800"
        }`}
      >
        {value}
      </span>
    </div>
  );
}

export default App;
