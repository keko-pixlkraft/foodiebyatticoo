import type { Presentation } from './analytics.js';

/** Tracks one continuous second in the foreground, cancelling dwell on scroll-out or overlays. */
export class QualifiedImpressions {
  private observer: IntersectionObserver | null = null;
  private timers = new Map<Element, ReturnType<typeof setTimeout>>();
  private seen = new Set<string>();
  private waitingImages = new Map<HTMLImageElement, () => void>();
  readonly record: (dish: string, mode: Presentation) => void;
  constructor(record: (dish: string, mode: Presentation) => void) { this.record = record; }
  stop() {
    this.observer?.disconnect();
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
    for (const [img, callback] of this.waitingImages) img.removeEventListener('load',callback);
    this.waitingImages.clear();
  }
  observe(root: HTMLElement, mode: Presentation, sessionId: string, enabled: () => boolean) {
    this.stop();
    if (!enabled() || document.hidden) return;
    const scrollRoot = mode === 'overview' ? root.querySelector('#overview-scroll') : null;
    this.observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const element = entry.target as HTMLElement;
        const dish = element.dataset.impressionDish;
        const key = sessionId+':'+dish;
        if (!dish || this.seen.has(key)) continue;
        if (entry.intersectionRatio < .5 || !enabled() || document.hidden) {
          clearTimeout(this.timers.get(element)); this.timers.delete(element); continue;
        }
        if (this.timers.has(element)) continue;
        const image = element.querySelector('img');
        if (!image?.complete || !image.naturalWidth) {
          if (image && !this.waitingImages.has(image)) {
            const loaded = () => { this.waitingImages.delete(image); this.observer?.unobserve(element); this.observer?.observe(element); };
            this.waitingImages.set(image,loaded);
            image.addEventListener('load',loaded,{once:true});
          }
          continue;
        }
        this.timers.set(element,setTimeout(() => {
          this.timers.delete(element);
          if (!element.isConnected || document.hidden || !enabled()) return;
          this.seen.add(key);
          this.record(dish,mode);
        },1000));
      }
    },{root:scrollRoot,threshold:[0,.5,1]});
    for (const element of root.querySelectorAll('[data-impression-dish]')) this.observer.observe(element);
  }
}
