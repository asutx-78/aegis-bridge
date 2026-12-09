import type { ScenarioHint } from "./schemas";

export interface DemoPreset {
  id: string;
  title: string;
  badge: string;
  description: string;
  scenarioHint: ScenarioHint;
  locationQuery: string;
  includeLiveWeather: boolean;
  textInput: string;
}

export const DEMO_PRESETS: DemoPreset[] = [
  {
    id: "medical-polypharmacy",
    title: "Medical Polypharmacy Chaos",
    badge: "MEDICAL",
    description:
      "Caretaker text dump mixing handwritten med notes, low blood sugar, dizziness, and conflicting pills.",
    scenarioHint: "MEDICAL",
    locationQuery: "Mumbai",
    includeLiveWeather: false,
    textInput:
      "URGENT pls help mom (74yo, diabetic + afib, Dadar West Mumbai) is super dizzy & sweating!! She might have taken TWO morning doses by mistake?? Note on fridge says: 'Metformin 500mg, Glipizide 5mg, Warfarin 2.5mg (or 5mg? smudged), Aspirin 81mg'. Glucometer just read 54 mg/dL 10 mins ago. She's slurring slightly when asked her name. No glucagon kit at home, neighbors not answering. What do I give her first? Should I give aspirin too??",
  },
  {
    id: "disaster-flash-flood",
    title: "Flash-Flood & Power Outage",
    badge: "DISASTER",
    description:
      "Fragmented SMS + voice transcript of rising floodwater, trapped senior, and downed power line.",
    scenarioHint: "DISASTER",
    locationQuery: "Bhubaneswar",
    includeLiveWeather: true,
    textInput:
      "[SMS 21:42] water already knee deep in ground floor Lane 4 Saheed Nagar, Bhubaneswar!! transformer sparked & wire hanging near metal gate. [Voice note] Mrs. Das (81, uses oxygen concentrator) is stuck on 1st floor, battery backup beeping ~20 mins left. Roads to Capital Hospital look flooded, 108 line busy twice. Need rescue boat + insulated power crew ASAP!",
  },
  {
    id: "civic-hazmat-leak",
    title: "Civic Road & Hazmat Leak",
    badge: "CIVIC",
    description:
      "Disorganized commuter report of a chemical tanker leak near a school intersection with wind concerns.",
    scenarioHint: "CIVIC",
    locationQuery: "Bengaluru",
    includeLiveWeather: true,
    textInput:
      "Huge tanker truck jackknifed at Silk Board Junction near school dismissal in Bengaluru! White-yellowish vapor/fumes leaking from rear valve, smells sharp like chlorine or ammonia. 3 traffic marshals + kids coughing and eyes burning. Outer Ring Road completely gridlocked so fire tenders might be blocked from the south. Which way is the wind blowing fumes? Should school shelter in place or evacuate?",
  },
];
