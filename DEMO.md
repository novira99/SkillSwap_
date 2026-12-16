# SkillSwap presentation and six-minute walkthrough

## Presentation outline

1. Students exchange time and knowledge without money.
2. Demonstrate two complementary skill profiles.
3. Explain React, Express, SQLite and authenticated REST requests.
4. Explain reciprocal matching and private communication.
5. Show reservations, scheduling and the transaction ledger.
6. Demonstrate mutual confirmation and reviews.
7. Present test evidence, timeout behavior and limitations.

## Before presenting

Install dependencies with npm install if needed. Run **npm run demo**. Wait for the printed address, normally http://127.0.0.1:5174. Use the identical address in a normal and a private window. Sign out if a previous session is open. Use only fictional information.

| Window | Email | Password | Initial state |
| --- | --- | --- | --- |
| Normal | maya@demo.test | LearnTogether24! | 2 total credits, 0.5 reserved, 1.5 available |
| Private | leo@demo.test | LearnTogether24! | 2 available credits |

Each launch creates a new SQLite file under data/demo-* with 20 fictional accounts. A separate demo cookie keeps normal local sessions independent. The script initializes a fictional accepted Guitar lesson that began an hour ago and lasted half an hour. It has no confirmations, transfer or review yet. The same server timing and settlement checks apply to this lesson as to any booking. A restart creates a new demonstration file and leaves prior databases untouched.

## Walkthrough

1. **0:00–0:45** Show the landing page and sign in. Explain 1 credit per hour and identify Maya's existing half-hour reservation.
2. **0:45–1:30** Show Maya's teaching and learning lists. In Discover select Music and search for Leo Park. Maya wants Guitar and teaches Photography. Leo offers Guitar and wants Photography. Each direction earns 50 points.
3. **1:30–2:15** Send Leo a message. Open Messages in his window and reply. Wait for Maya's open chat to refresh.
4. **2:15–3:30** From Leo's profile request a new 0.5-hour Guitar lesson for tomorrow. Maya now has 1 available and 1 reserved. Leo accepts the new request. Point out that it has no completion button yet. Cancel this future lesson as Leo. Watch Maya's open Dashboard or booking form return to 1.5 available. Allow a few seconds for polling.
5. **3:30–4:45** Open Exchanges in both windows. Choose the earlier accepted lesson, which has already ended. Confirm first as Leo. Explain that one confirmation moves no credits. Confirm as Maya. The final balances are Maya 1.5 available with zero reserved and Leo 2.5 available. Their total remains 4.
6. **4:45–5:30** Submit a five-star review with feedback as Maya. Open Leo's Profile. Show the feedback and explain the one-review-per-participant restriction.
7. **5:30–6:00** Show the architecture and test summary. Explain that unaccepted requests expire at the start and abandoned confirmations release the reservation seven days after the end without payment. Sign out.

Stop with Ctrl+C. For a fresh rehearsal run npm run demo again. For the persistent application use npm run dev instead. Repeating npm run seed does not reset existing accounts.
