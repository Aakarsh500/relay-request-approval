import { type Item, type Category, type Status, people } from "./model";
import { createDraft, applyChange } from "./workflow";

const examples: [string, Category, Status, string][] = [
  [
    "Figma editor access",
    "Access",
    "Submitted",
    "Please grant edit access to the design system project so I can update components for the website launch.",
  ],
  [
    "External monitor for workstation",
    "Equipment",
    "Approved",
    "I'd like a 27-inch QHD monitor for my desk to test responsive layouts alongside design files.",
  ],
  [
    "Team offsite travel",
    "Travel",
    "Draft",
    "Round-trip tickets to Bengaluru for the product team offsite in February.",
  ],
  [
    "Notion Plus subscription",
    "Software",
    "Submitted",
    "Upgrade our workspace to Plus to keep a longer page history and collaborate with external writers.",
  ],
  [
    "Client lunch reimbursement",
    "Expenses",
    "Rejected",
    "Please reimburse ₹2,450 for lunch with the client team after our quarterly review.",
  ],
  [
    "Annual leave in January",
    "Time off",
    "Approved",
    "Requesting three days of annual leave from January 12 to 14. I have arranged coverage with my teammate.",
  ],
  [
    "GitHub organization access",
    "Access",
    "Submitted",
    "I need contributor access to the application repository to start the onboarding tasks.",
  ],
  [
    "Noise-cancelling headphones",
    "Equipment",
    "Cancelled",
    "For working in the shared space during support calls.",
  ],
  [
    "Linear workspace upgrade",
    "Software",
    "Approved",
    "Add five seats for new hires starting next Monday.",
  ],
  [
    "Design conference pass",
    "Expenses",
    "Draft",
    "Conference registration for the spring design event.",
  ],
  [
    "Staging database access",
    "Access",
    "Approved",
    "Read-only access for checking migration results.",
  ],
  [
    "Mumbai customer visit",
    "Travel",
    "Submitted",
    "Train tickets and two nights at a hotel for the customer kickoff meeting.",
  ],
  [
    "Keyboard replacement",
    "Equipment",
    "Approved",
    "The spacebar on my current keyboard no longer works reliably.",
  ],
  [
    "Cloud storage upgrade",
    "Software",
    "Rejected",
    "Upgrade to the next storage tier for the video archive.",
  ],
  [
    "Personal day",
    "Time off",
    "Approved",
    "One day off for a family commitment. Coverage is arranged.",
  ],
  [
    "Training allowance",
    "Expenses",
    "Approved",
    "Reimbursement for the TypeScript workshop.",
  ],
  [
    "Analytics dashboard access",
    "Access",
    "Submitted",
    "View permissions for the product metrics dashboard to prepare the monthly report.",
  ],
  [
    "Team workshop venue",
    "Other",
    "Cancelled",
    "Reserve a space for our planning session.",
  ],
  [
    "USB-C hub",
    "Equipment",
    "Approved",
    "Adapter to connect the conference room screen.",
  ],
  [
    "Illustration library",
    "Software",
    "Draft",
    "An annual license for the new website assets.",
  ],
  [
    "Airport transfer",
    "Travel",
    "Rejected",
    "Taxi fare from the airport after the last client visit.",
  ],
  [
    "VPN access",
    "Access",
    "Approved",
    "Remote access for working while travelling.",
  ],
  [
    "Co-working day pass",
    "Expenses",
    "Approved",
    "Day pass near the client site for the project handover.",
  ],
  [
    "Quarterly planning day",
    "Other",
    "Approved",
    "Book a meeting room for the full team.",
  ],
];
export function seed(now: number): Item[] {
  const [creator, reviewer] = people;
  return examples.map(([title, category, status, description], index) => {
    const ages = [
      12, 95, 210, 345, 1340, 1550, 2700, 3100, 4820, 7020, 7670, 7910, 8230,
      10900, 11650, 13000, 14530, 15600, 16150, 17000, 18800, 19800, 20800,
      23700,
    ];
    const end = now - ages[index] * 60000;
    const start =
      end -
      (status === "Draft" ? 0 : status === "Submitted" ? 900000 : 15300000);
    let item = createDraft(
      creator,
      { title, category, description },
      "REQ-" + (1048 - index),
      start,
    );
    if (status !== "Draft")
      item = applyChange(
        creator,
        item,
        { action: "submit", version: 1 },
        start + 900000,
      );
    if (
      status === "Approved" ||
      status === "Rejected" ||
      status === "Cancelled"
    ) {
      item = applyChange(
        status === "Cancelled" ? creator : reviewer,
        item,
        {
          action:
            status === "Approved"
              ? "approve"
              : status === "Rejected"
                ? "reject"
                : "cancel",
          version: 2,
        },
        end,
      );
    }
    return item;
  });
}
