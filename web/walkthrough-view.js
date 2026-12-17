const $ = (id) => document.getElementById(id);

function element(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

export function numberRing(ring, number, x, y) {
  if (!number) {
    if (ring.hasAttribute('data-step')) delete ring.dataset.step;
    return;
  }
  if (ring.dataset.step !== String(number)) ring.dataset.step = number;
  ring.classList.toggle('number-left', x > 0.83);
  ring.classList.toggle('number-below', y < 0.12);
}

function photoFigure(photo, number) {
  const figure = element('figure', 'walk-photo');
  figure.dataset.frame = photo.id;
  const picture = element('div', 'walk-picture');
  const img = element('img');
  img.loading = 'lazy';
  img.alt = photo.target ? 'Step ' + number + '. ' + photo.target.label + ' circled on the captured frame.' : 'Camera frame for step ' + number;
  img.src = 'data:image/jpeg;base64,' + photo.jpeg;
  picture.append(img);
  if (photo.target) {
    const { x, y } = photo.target;
    const ring = element('span', 'target-ring');
    ring.setAttribute('aria-hidden', 'true');
    ring.style.left = (100 * x) + '%';
    ring.style.top = (100 * y) + '%';
    numberRing(ring, number, x, y);
    picture.append(ring);
  }
  const label = [photo.target?.label || 'No visible target', photo.time].filter(Boolean).join(' · ');
  figure.append(picture, element('figcaption', '', label));
  return figure;
}

export class WalkthroughView {
  constructor(walk) {
    this.walk = walk;
    this.cards = new Map();
    this.replayIndex = -1;
    this.utterance = null;
    $('replay-prev').onclick = () => this.showReplay(this.replayIndex - 1);
    $('replay-next').onclick = () => this.showReplay(this.replayIndex + 1);
    $('replay-read').onclick = () => this.read(this.replayIndex, this.replayEnd);
    $('replay-close').onclick = () => {
      this.closeReplay();
      $('walk-repeat').focus();
    };
  }

  save(step, frameId) {
    let card = this.cards.get(step.number);
    if (!card) {
      const li = element('li', 'walk-step');
      li.value = step.number;
      const title = element('h3', '', 'Step ' + step.number);
      const text = element('p', 'walk-instruction');
      const current = element('div');
      const earlier = element('details', 'walk-earlier');
      const summary = element('summary');
      earlier.append(summary);
      li.append(title, text, current, earlier);
      $('walk-list').prepend(li);
      card = { current, text, earlier, summary, figures: new Map() };
      this.cards.set(step.number, card);
    }
    const latest = step.photos[0];
    card.text.textContent = latest.answer;
    const photo = step.photos.find((p) => p.id === frameId);
    const figure = photoFigure(photo, step.number);
    const old = card.figures.get(frameId);
    if (old) old.replaceWith(figure);
    else {
      const previous = card.current.firstElementChild;
      if (previous) card.summary.after(previous);
      card.current.replaceChildren(figure);
    }
    card.figures.set(frameId, figure);
    card.earlier.hidden = step.photos.length === 1;
    card.summary.textContent = 'Earlier photos (' + (step.photos.length - 1) + ')';
  }

  clear() {
    this.closeReplay();
    this.cards.clear();
    $('walk-list').replaceChildren();
  }

  stopSpeech() {
    if (this.utterance) {
      this.utterance = null;
      window.speechSynthesis?.cancel();
    }
  }

  closeReplay() {
    this.stopSpeech();
    this.replayIndex = -1;
    $('walk-replay').hidden = true;
    $('walk-list').hidden = false;
    $('replay-frame').replaceChildren();
  }

  replay(command) {
    const steps = this.walk.steps;
    const index = command === 'all' ? 0 : command === 'last' ? steps.length - 1 : command - 1;
    if (!steps[index]) return false;
    this.replayEnd = command === 'all' ? steps.length - 1 : index;
    this.showReplay(index);
    $('replay-title').focus({ preventScroll: true });
    $('walk-history').scrollIntoView({ block: 'start' });
    this.read(index, this.replayEnd);
    return true;
  }

  showReplay(index) {
    const step = this.walk.steps[index];
    if (!step) return;
    this.stopSpeech();
    this.replayIndex = index;
    $('walk-replay').hidden = false;
    $('walk-list').hidden = true;
    $('replay-title').textContent = 'Step ' + step.number + ' of ' + this.walk.steps.length;
    $('replay-text').textContent = step.photos[0].answer;
    $('replay-frame').replaceChildren(photoFigure(step.photos[0], step.number));
    $('replay-prev').disabled = index === 0;
    $('replay-next').disabled = index === this.walk.steps.length - 1;
    $('replay-status').textContent = '';
  }

  read(index, end) {
    this.stopSpeech();
    const synth = window.speechSynthesis;
    if (!synth || !window.SpeechSynthesisUtterance) {
      $('replay-status').textContent = 'Read-aloud is unavailable in this browser. Use Next to review the pictures.';
      return;
    }
    const text = this.walk.steps[index].photos[0].answer;
    const utterance = new SpeechSynthesisUtterance('Step ' + (index + 1) + '. ' + text);
    this.utterance = utterance;
    // The replay uses the saved instruction and the device's speech controls.
    const voice = synth.getVoices().find((v) => v.localService && v.lang.split('-')[0] === document.documentElement.lang);
    if (voice) utterance.voice = voice;
    $('replay-status').textContent = 'Tap Read aloud if audio does not start.';
    utterance.onstart = () => {
      if (this.utterance === utterance) $('replay-status').textContent = 'Reading step ' + (index + 1) + '.';
    };
    utterance.onend = () => {
      if (this.utterance !== utterance) return;
      this.utterance = null;
      if (index < end) {
        this.showReplay(index + 1);
        this.read(index + 1, end);
      } else $('replay-status').textContent = 'Replay finished.';
    };
    utterance.onerror = () => {
      if (this.utterance !== utterance) return;
      this.utterance = null;
      $('replay-status').textContent = 'Tap Read aloud to try audio again, or use Next.';
    };
    synth.speak(utterance);
  }
}
