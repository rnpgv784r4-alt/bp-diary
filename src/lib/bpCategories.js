/**
 * American Heart Association blood pressure categories.
 * When the two numbers fall into different groups, the higher-risk group wins
 * (e.g. 150/55 is "High: Stage 2", not "Low").
 *
 * Text inside **double stars** is shown in bold.
 */
export const CATEGORIES = {
  crisis: {
    label: 'Severe: Act Now',
    plain: 'Follow the steps above now.', tint: 'text-crisis', // Today: one line after the colored word
    icon: 'alert', // shown with the word and the color, never color alone
    short: 'Severe',
    pdfLabel: 'Severe / Crisis',
    badge: 'bg-white text-cr-bg border-white',
    card: 'bg-cr-bg text-cr-ink border-cr-bd',
    chip: 'bg-cr-bg text-cr-ink border-cr-bd',
    pdfFill: [255, 214, 214],
    title: 'This reading is very high.',
    body: [
      'Stay calm and sit quietly. **Wait 1 minute, then test again.**',
      'If it is still above 180 / 120, **call your doctor right away.**',
      '**Call 911 now** if you have chest pain, shortness of breath, back pain, numbness or weakness, changes in vision, or trouble speaking.',
    ],
  },
  stage2: {
    label: 'High: Stage 2',
    plain: 'Call your doctor soon.', tint: 'text-s2-ink', // Today: one line after the colored word
    icon: 'up2', // shown with the word and the color, never color alone
    short: 'High 2',
    pdfLabel: 'High - Stage 2',
    badge: 'bg-s2-bg text-s2-ink border-s2-bd',
    card: 'bg-s2-bg text-s2-ink border-s2-bd',
    chip: 'bg-s2-bg text-s2-ink border-s2-bd',
    pdfFill: [255, 222, 212],
    title: 'This reading is high.',
    body: [
      'Your numbers are well above the healthy target.',
      'Please **share your log with your doctor** soon. The Doctor tab makes this easy.',
      'Keep logging morning and evening so your doctor can see the full picture.',
    ],
  },
  stage1: {
    label: 'High: Stage 1',
    plain: 'Share with your doctor.', tint: 'text-s1-ink', // Today: one line after the colored word
    icon: 'up', // shown with the word and the color, never color alone
    short: 'High 1',
    pdfLabel: 'High - Stage 1',
    badge: 'bg-s1-bg text-s1-ink border-s1-bd',
    card: 'bg-s1-bg text-s1-ink border-s1-bd',
    chip: 'bg-s1-bg text-s1-ink border-s1-bd',
    pdfFill: [255, 234, 212],
    title: 'This reading is moderately high.',
    body: [
      'One reading is just a snapshot. Numbers go up and down during the day.',
      '**Keep logging consistently**, and mention the pattern at your next doctor visit.',
    ],
  },
  low: {
    label: 'Low',
    plain: 'Tell your doctor if dizzy.', tint: 'text-lo-ink', // Today: one line after the colored word
    icon: 'down', // shown with the word and the color, never color alone
    short: 'Low',
    pdfLabel: 'Low',
    badge: 'bg-lo-bg text-lo-ink border-lo-bd',
    card: 'bg-lo-bg text-lo-ink border-lo-bd',
    chip: 'bg-lo-bg text-lo-ink border-lo-bd',
    pdfFill: [221, 232, 251],
    title: 'This reading is on the low side.',
    body: [
      'Sit or lie down for a few minutes and **drink a glass of water**.',
      'Stand up slowly.',
      'If you feel **dizzy or lightheaded**, contact your doctor.',
    ],
  },
  elevated: {
    label: 'Elevated',
    plain: 'A little high. Keep logging.', tint: 'text-el-ink', // Today: one line after the colored word
    icon: 'up', // shown with the word and the color, never color alone
    short: 'Elevated',
    pdfLabel: 'Elevated',
    badge: 'bg-el-bg text-el-ink border-el-bd',
    card: 'bg-el-bg text-el-ink border-el-bd',
    chip: 'bg-el-bg text-el-ink border-el-bd',
    pdfFill: [255, 246, 204],
    title: 'Slightly above normal.',
    body: [
      'Your top number is a little above the healthy target. Nothing to worry about from one reading.',
      'Keep up your logging. It helps you and your doctor spot trends.',
    ],
  },
  normal: {
    label: 'Normal',
    plain: 'In the healthy range.', tint: 'text-ok-ink', // Today: one line after the colored word
    icon: 'check', // shown with the word and the color, never color alone
    short: 'Normal',
    pdfLabel: 'Normal',
    badge: 'bg-ok-bg text-ok-ink border-ok-bd',
    card: 'bg-ok-bg text-ok-ink border-ok-bd',
    chip: 'bg-ok-bg text-ok-ink border-ok-bd',
    pdfFill: [226, 243, 231],
    title: 'Wonderful! A healthy reading. 🎉',
    body: ['Your numbers are right in the healthy range. **Keep doing what you are doing!**'],
  },
}

export const CATEGORY_ORDER = ['normal', 'elevated', 'stage1', 'stage2', 'crisis', 'low']

export function categorize(sys, dia) {
  if (sys > 180 || dia > 120) return 'crisis'
  if (sys >= 140 || dia >= 90) return 'stage2'
  if (sys >= 130 || dia >= 80) return 'stage1'
  if (sys < 90 || dia < 60) return 'low'
  if (sys >= 120) return 'elevated'
  return 'normal'
}

export const catOf = (r) => CATEGORIES[categorize(r.sys, r.dia)]
