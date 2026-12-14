import { clear } from './dom';

// Screens are functions that build a subtree and return an optional teardown.
// The router mounts one at a time into #app and runs the previous teardown first
// — important so recording/keyboard/rAF listeners never leak across screens.

export type Teardown = () => void;
export type Screen = (root: HTMLElement) => Teardown | void;

export class Router {
  private teardown: Teardown | void = undefined;

  constructor(private root: HTMLElement) {}

  show(screen: Screen): void {
    if (typeof this.teardown === 'function') this.teardown();
    clear(this.root);
    this.teardown = screen(this.root);
    this.root.scrollTop = 0;
  }
}
