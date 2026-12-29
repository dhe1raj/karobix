import type { ArticleDef } from "./articles";

export const ARTICLES_MORE_1: ArticleDef[] = [
  {
    slug: "kot-and-kitchen-display-station-routing",
    path: "/resources/kot-and-kitchen-display-station-routing",
    keyword: "KOT and kitchen display system",
    title: "KOT and Kitchen Display: How Station Routing Works | KAROBIX",
    description:
      "How KOT routing and a kitchen display system work together: mapping dishes to stations, tracking ticket statuses, handling rounds and keeping the floor and kitchen in sync.",
    eyebrow: "Guide · Kitchen operations",
    h1: "KOT and kitchen display: how station routing works",
    lead:
      "A kitchen ticket is useful only when the right station sees it at the right time. Here is how station routing and a kitchen display work together, and what to set up before a busy service.",
    datePublished: "2026-12-29",
    dateModified: "2026-12-29",
    readMinutes: 6,
    sections: [
      {
        heading: "What a KOT does",
        paragraphs: [
          "KOT stands for Kitchen Order Ticket. It lists the dishes from an order that a particular kitchen section needs to prepare. Without routing, every station reads the entire order and picks out its own items, which slows the line and causes mistakes.",
          "With routing, each dish is mapped to a station such as main kitchen, tandoor, beverages, desserts or bakery. When an order is sent, the software groups the items by station and creates a separate ticket for each. A station only sees what it has to make.",
        ],
      },
      {
        heading: "Why station routing matters",
        bullets: [
          "Less reading: a station does not scan items it will never prepare.",
          "Clear ownership: each ticket belongs to one section, so items do not wait for someone else to notice them.",
          "Better timing: a station can start items as they arrive instead of waiting for a full order to be read.",
          "Cleaner handover: the pass can see which station has finished which item.",
        ],
      },
      {
        heading: "From paper slips to a kitchen display",
        paragraphs: [
          "A kitchen display system, or KDS, replaces paper slips with a screen. New tickets appear automatically, and staff move each ticket through a small set of clear statuses. In KAROBIX the statuses are New, Accepted, Preparing, Ready and Served.",
          "The advantage over paper is shared state. The floor can see that a dish is being prepared without walking to the kitchen, and the manager can see how many tickets are open. Paper can still be useful, so the kitchen display should not stop you printing a KOT when needed.",
        ],
      },
      {
        heading: "Setting it up properly",
        bullets: [
          "Map every dish to a station, including drinks and sides. A dish with no station has nowhere to go.",
          "Keep station names simple and match the names your kitchen staff already use.",
          "Decide which dishes are sent together and which need separate station tickets.",
          "Test the display on the screen, tablet or browser your kitchen will actually use.",
          "Set a clear rule for who moves tickets to Ready and who confirms Served.",
          "Make sure the kitchen login can see kitchen screens only, not billing or owner reports.",
        ],
      },
      {
        heading: "How rounds and cancellations should behave",
        paragraphs: [
          "Guests often add dishes during a meal. A good system adds a new round to the same order and sends a fresh ticket with only the new items. It should not open a second bill or resend dishes that were already prepared.",
          "When an item is cancelled or changed, the kitchen should see the change and the original order history should remain intact with a reason. Hiding the edit creates confusion at the pass and at the counter.",
        ],
      },
      {
        heading: "What to check in KAROBIX Kitchen",
        paragraphs: [
          "KAROBIX Kitchen is a full-screen board with a station filter and automatic refresh. Tickets move from New to Accepted, Preparing, Ready and Served, with timestamps on each change. KOTs can be printed through the browser if your kitchen still wants a paper copy.",
          "The current build runs in a web browser and does not include direct silent thermal or ESC-POS printer control. Plan your screen and printer setup around that before go-live.",
        ],
      },
    ],
    faqs: [
      { q: "What is the difference between a KOT and an invoice?", a: "A KOT tells the kitchen what to prepare and is split by station. An invoice is the customer's bill with prices, taxes and payment details. KAROBIX creates kitchen tickets when an order is sent and creates the tax invoice at billing." },
      { q: "Can a station filter show only its own tickets?", a: "Yes. KAROBIX Kitchen has a station filter so each section of the kitchen sees only its tickets, and the board refreshes automatically." },
      { q: "Does the kitchen display work without internet?", a: "No. KAROBIX Kitchen needs network access. KAROBIX Go can queue new waiter orders on the device while offline, but the kitchen board and billing screens need a connection." },
      { q: "What should I test on a kitchen display before a live service?", a: "Map a few dishes to each station, send a table order and check that every station receives only its items. Add a round and confirm it creates a new ticket without a second bill. Move a ticket through New, Accepted, Preparing, Ready and Served, then cancel an item and confirm the original history stays visible with a reason." },
    ],
    related: ["/kot-and-kitchen-display-software", "/restaurant-pos-software", "/restaurant-online-order-management-software"],
  },
  {
    slug: "recipe-linked-restaurant-inventory",
    path: "/resources/recipe-linked-restaurant-inventory",
    keyword: "recipe linked restaurant inventory",
    title: "Recipe-Linked Restaurant Inventory: How It Works | KAROBIX",
    description:
      "How recipe-linked inventory deducts ingredients from real sales, reverses them on refunds and builds a stock ledger you can actually explain at month end.",
    eyebrow: "Guide · Inventory",
    h1: "Recipe-linked restaurant inventory, explained",
    lead:
      "A stock count tells you what is left. A stock ledger tells you why. Recipe-linked inventory connects the two by deducting ingredients when a dish is actually paid for.",
    datePublished: "2026-12-29",
    dateModified: "2026-12-29",
    readMinutes: 6,
    sections: [
      {
        heading: "The problem with manual stock updates",
        paragraphs: [
          "Most restaurants count stock at month end and compare it with purchases. If the numbers do not match, there is no easy way to tell whether the difference came from wastage, over-portioning, an untracked transfer, a counting error or a purchase entered late.",
          "Manual daily updates fail for a simple reason: the busiest people in the restaurant have the least time to update a register. Recipe-linked inventory removes that manual step for the dishes you track.",
        ],
      },
      {
        heading: "How a recipe links dishes to ingredients",
        paragraphs: [
          "A recipe lists the ingredients and quantities needed for one portion of a dish. For example, a dish may use a measured quantity of paneer, oil, spices and packaging. You define these quantities once in the software.",
          "When a customer pays for that dish, the system multiplies the recipe quantity by the number of portions and deducts each ingredient from the branch's stock. The deduction is written as a movement in the stock ledger, linked to the invoice.",
        ],
      },
      {
        heading: "Why deduction happens on payment",
        paragraphs: [
          "An order is not a sale until it is billed and paid. If stock is deducted when an order is placed, cancelled items and unpaid bills create wrong balances. KAROBIX deducts recipe-linked ingredients when the first payment on an invoice is confirmed.",
          "When a refund or invoice cancellation happens, the linked quantities are reversed proportionally. The original movements remain in the ledger, so the history stays complete and traceable.",
        ],
      },
      {
        heading: "Start with the ingredients that matter",
        paragraphs: [
          "You do not need a recipe for every dish on day one. Start with ingredients that are expensive, frequently short or easy to waste, such as paneer, cheese, meat, cooking oil or packaging. Add more recipes as your kitchen team gains confidence.",
          "Have a kitchen lead verify quantities. A recipe that says 120 grams but the kitchen actually uses 150 grams will make stock drift. Review recipes after the first week of real data.",
        ],
      },
      {
        heading: "What else belongs in the stock ledger",
        bullets: [
          "Opening stock: what you counted on day one.",
          "Purchases: goods receipts against a purchase order or direct purchase.",
          "Sale deductions and reversals: automatic from paid invoices, refunds and cancellations.",
          "Wastage: spoilage, spills or burnt items, recorded with a reason.",
          "Adjustments: corrections after a physical count, with a reason and the staff member.",
          "Transfers: stock sent from one branch to another, recorded on both sides.",
          "Low stock: compare the balance with each ingredient's reorder level.",
        ],
      },
      {
        heading: "Purchase orders are not stock",
        paragraphs: [
          "A purchase order is a plan. Stock should change only when goods actually arrive. In KAROBIX a purchase order moves from draft to ordered, partially received, received or cancelled, and stock increases only when a goods receipt posts to the ledger with a reference.",
          "This separation matters at month end. It answers whether an ingredient is missing because it was never delivered, or because it was used more than expected.",
        ],
      },
      {
        heading: "A simple monthly routine",
        paragraphs: [
          "Review low-stock and movement reports weekly. Check wastage entries for patterns. Count a few high-value ingredients weekly instead of everything at month end. When the count differs, use the ledger to find the movements and record a reasoned adjustment.",
          "KAROBIX stock balances are calculated from recorded movements, and stock reports can be exported as CSV. Automatic deduction depends on recipes being configured and verified by your team.",
        ],
      },
    ],
    faqs: [
      { q: "Does KAROBIX deduct stock when an order is placed or when it is paid?", a: "When the first payment on an invoice is confirmed. That avoids deducting stock for orders that are cancelled or never paid. Refunds and cancellations reverse the linked quantities proportionally." },
      { q: "Do I need recipes for every dish?", a: "No. Start with high-value or high-usage ingredients and add recipes over time. Dishes without recipes do not deduct stock automatically." },
      { q: "Can I import opening stock?", a: "Yes. Smart Import reads Excel, CSV, PDF files with a text layer, images through English OCR or pasted text. Rows remain drafts until someone reviews and approves them." },
      { q: "How do I correct stock after a physical count?", a: "Count the ingredient, compare it with the KAROBIX balance and record an adjustment with the quantity difference and a reason. The original ledger movements stay in place, so the adjustment explains the gap instead of deleting history. Wastage and transfers are recorded as separate movements with the staff member who posted them." },
    ],
    related: ["/restaurant-inventory-management-software", "/restaurant-management-software", "/cloud-kitchen-management-software"],
  },
];
