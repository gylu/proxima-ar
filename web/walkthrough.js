const numberWords = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const ordinals = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];

function stepNumber(word) {
  if (/^\d+(?:st|nd|rd|th)?$/.test(word)) return parseInt(word, 10);
  if (ordinals.includes(word)) return ordinals.indexOf(word) + 1;
  if (numberWords.includes(word)) return numberWords.indexOf(word);
  const tens = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  const [ten, one] = word.split(' ');
  if (tens.includes(ten) && (!one || numberWords.slice(1, 10).includes(one)))
    return (tens.indexOf(ten) + 2) * 10 + (one ? numberWords.indexOf(one) : 0);
  return null;
}

// Match commands about the saved instructions. "How do I repeat a pattern?" is a new task.
export function replayCommand(input) {
  const words = input.toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const text = words.replace(/^(?:(?:hey |okay |ok )?proxima |please |(?:can|could|would|will) you )+/, '')
    .replace(/(?: please| for me| to me| again| once more| one more time)+$/, '').trim();
  const single = /^(?:(?:repeat|replay|review|read|show me|go back to|go over|remind me of|what (?:was|is)) (?:the )?)?(?:step (?:number )?([a-z0-9]+(?: [a-z]+)?)|([a-z0-9]+) step)$/.exec(text);
  if (single) {
    const word = single[1] || single[2];
    if (word === 'last' || word === 'latest' || word === 'current' || word === 'previous') return 'last';
    const n = stepNumber(word);
    if (n !== null) return n;
  }
  if (/^(repeat|replay|recap|say that|say it|read that back|play that back|what were the steps|what did you say|what were the instructions|start (?:over )?from the beginning)$/.test(text)) return 'all';
  if (/^(?:what (?:do i|should i|am i supposed to) do|how do i do (?:it|that))$/.test(text) && /\b(?:again|once more|one more time)\b/.test(words)) return 'all';
  if (/^(?:repeat|replay|recap|review|read(?: back| out| aloud)?|go (?:back )?over|talk me through|walk me through|show me|remind me(?: of)?|tell me) (?:all (?:of )?)?(?:(?:the|these|those|my|your|saved|previous|numbered) )*(?:steps|instructions|walkthrough|directions|what to do|what i (?:should|need to) do|what you (?:just )?(?:said|told me)|that|it|them)(?: (?:in order|out loud|aloud|from the beginning))?$/.test(text)) return 'all';
  return null;
}

function sameInstruction(photo, result, question) {
  if (!photo || photo.question !== question) return false;
  const normalize = (text) => text.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.!?]+$/, '');
  if (normalize(photo.answer) !== normalize(result.answer)) return false;
  const before = photo.target, after = result.target;
  if (!before || !after) return true;
  if (before.id && after.id) return before.id === after.id;
  return normalize(before.label) === normalize(after.label) || Math.hypot(before.x - after.x, before.y - after.y) < .08;
}

export class Walkthrough {
  constructor(onTick) {
    this.onTick = onTick;
    this.steps = [];
    this.running = false;
    this.goal = '';
    this.timer = null;
    this.lastCapture = null;
  }
  start(goal = '') {
    this.pause();
    this.goal = goal;
    this.running = true;
  }
  disarm() {
    clearTimeout(this.timer);
    this.timer = null;
  }
  pause() {
    this.disarm();
    this.running = false;
  }
  captured(goal) {
    this.disarm();
    this.goal = goal;
    this.lastCapture = performance.now();
  }
  schedule() {
    this.disarm();
    if (!this.running || !this.goal) return;
    const elapsed = this.lastCapture === null ? 5000 : performance.now() - this.lastCapture;
    this.timer = setTimeout(() => {
      this.timer = null;
      if (this.running) this.onTick(this.goal);
    }, Math.max(0, 5000 - elapsed));
  }
  context() {
    const last = this.steps.at(-1);
    return { step: last?.number ?? 0, instruction: last?.photos[0].answer ?? '' };
  }
  save(result, frame, capturedTime) {
    if (!['new', 'same'].includes(result.stepAction) || !frame.jpeg) return null;
    // Only a deliberate same-frame retry can revisit an existing picture.
    let step = this.steps.find((item) => item.photos.some((p) => p.id === frame.frameId));
    if (!step) {
      const last = this.steps.at(-1);
      // Providers sometimes call an unchanged instruction "new" on the next frame.
      if (result.stepAction === 'same' || sameInstruction(last?.photos[0], result, frame.question)) step = last;
      if (!step) {
        step = { number: this.steps.length + 1, photos: [] };
        this.steps.push(step);
      }
    }
    const photo = { id: frame.frameId, jpeg: frame.jpeg, time: capturedTime,
      question: frame.question, answer: result.answer, target: result.target };
    const index = step.photos.findIndex((p) => p.id === photo.id);
    if (index < 0) step.photos.unshift(photo);
    else step.photos[index] = photo;
    return step;
  }
  clear() {
    this.pause();
    this.goal = '';
    this.lastCapture = null;
    this.steps = [];
  }
}
