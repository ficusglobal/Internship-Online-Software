// Copy for the home page's FAQ. Every answer describes something the portal really does (API guide and screens).

export interface Faq {
  question: string;
  answer: string;
}

export const STUDENT_FAQS: Faq[] = [
  {
    question: "How do I register for an internship?",
    answer:
      "Choose “Student registration”, enter your mobile number and email, fill in your details (personal, college, Purposed Course and batch), review them and create your account. Then upload your college consent letter and pay the convenience fee. The form saves your progress, so a refresh does not lose what you typed.",
  },
  {
    question: "Why is my email important?",
    answer:
      "Attendance, class timings and internship instructions are sent to the email you enter, so type it carefully. After payment your WhatsApp group link is also shown on your student home.",
  },
  {
    question: "Which documents do I need?",
    answer:
      "A consent letter signed by your college is required before you can pay: a photo or PDF of it of any size (made smaller than 500 KB automatically). A passport-size photo of any size can be added later from your student home; it is resized automatically. Keep your university registration number ready; the college roll number is optional.",
  },
  {
    question: "How do I pay?",
    answer:
      "Payment opens as soon as your consent letter is uploaded and not rejected. You pay through Razorpay Checkout with UPI, debit card, credit card or net banking. If a cyber cafe registers you, it may also take the fee in cash (only cafes allowed by the admin). The convenience fee is shown in the last step of the registration and cannot be edited. If you close the tab after paying, just refresh: the payment is confirmed automatically.",
  },
  {
    question: "When do I get my acceptance letter?",
    answer:
      "The moment your payment is confirmed and your status shows Enrolled. Open it from your student home, check the letter number and download it as a PDF. It carries a QR code so a college can verify that it is genuine.",
  },
  {
    question: "How does QR verification work?",
    answer:
      "Anyone can scan the QR code on the letter. A public page shows whether the letter is genuine, no longer active, or unknown, along with the student's name, college and internship details. No login is needed, and the mobile number is hidden except for its first and last digits.",
  },
  {
    question: "My consent letter was rejected. What now?",
    answer:
      "You will see the reason the reviewer wrote. Upload a corrected letter from the same step; payment stays blocked until a new letter is uploaded. A letter that has already been approved cannot be replaced.",
  },
  {
    question: "Can I change my photo or details later?",
    answer:
      "You can change your photo from your student home until the acceptance letter is issued. After that, only an administrator can change it, so please contact support for any correction.",
  },
  {
    question: "I forgot my password.",
    answer:
      "On the student login page choose “Forgot password?”, enter your email, type the code we send and set a new password. Then sign in as usual.",
  },
  {
    question: "How do I join the WhatsApp group of my batch?",
    answer:
      "After payment the group link appears on your acceptance letter page and is emailed to you. If the group for your college and batch is not ready yet, the link follows by email as soon as the administrator adds it.",
  },
];

export const CAFE_FAQS: Faq[] = [
  {
    question: "How can my cyber cafe become a partner?",
    answer:
      "Open “Become a cyber cafe partner”, enter your shop name, owner name, address and mobile number, verify your email with the 6-digit code we send, set a password and create the account. You can sign in straight away. New cafes are inactive at first. Once an administrator activates your cafe (we email you), you can register students from the Internship Registration button.",
  },
  {
    question: "How do I register a student?",
    answer:
      "Use the same registration form students use. You stay signed in as the cafe, so the registration is linked to your cafe. Type the student's email carefully: classes and instructions are sent there. After the details you upload the consent letter and take the payment.",
  },
  {
    question: "How is the payment made?",
    answer:
      "The convenience fee is shown in the last step and is paid online through Razorpay Checkout (UPI, cards, net banking). If the admin has allowed your cafe to take cash, an “Accept cash” button is shown too, up to your cash limit; you hand the cash over to the admin later. You never type an amount. When the payment is confirmed the student is enrolled and the acceptance letter can be downloaded or printed.",
  },
  {
    question: "Can I see all the students I registered?",
    answer:
      "Yes. Your Students page lists everyone you registered, with cards for Total, Paid, Payment pending and Cancelled. Click a card or use the filters (university, college, Purposed Course, batch, status) and the search box. The view is saved in the page address, so you can bookmark or share it.",
  },
  {
    question: "Can I see students registered by other cafes?",
    answer:
      "No. A cafe can only open the students it registered itself; any other student is refused. This keeps every cafe's students private.",
  },
  {
    question: "What if the student is already registered?",
    answer:
      "Email, mobile number and university registration number are unique. If one is already in use, the form tells you which field and the student can sign in with the existing account instead.",
  },
  {
    question: "Where can I get help?",
    answer:
      "Write to training@ficusglobal.com or call 7654441009. The same details are at the bottom of the home page.",
  },
];
