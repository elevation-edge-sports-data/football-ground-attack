/** True while the playbook strip owns arrow keys and the left stick. */
let capture = false;

export function setPlaybookCapture(on: boolean) {
  capture = on;
}

export function playbookCapturesMove() {
  return capture;
}
