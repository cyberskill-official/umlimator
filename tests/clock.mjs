// The clock the timed tests read: CPU time of this thread, in milliseconds. A timed test compares the time a piece of code
// takes with a budget, or with the time it takes on a smaller input ("4x the input takes at most 8x the time"). Wall time
// (performance.now()) counts the time the process waits for a core too, so on a loaded machine (CI's shared runners, a laptop
// running other work) one sample stretches by whatever ran in between and a test fails with no change in the code: 7 of
// 331 timed tests failed so under load (audit 2026-12-15). The thread's own CPU time counts only the work this thread did,
// and leaves out the garbage collector's and the compiler's helper threads, whose share grows with the heap. The code under
// test runs on this thread, so a quadratic blow-up still shows in full. Node before 22.19 lacks threadCpuUsage(): the
// process's CPU time then, which still leaves out waiting.
// tests/timed-titles.test.mjs counts a test that calls a name imported from this file as one that reads a clock.
export const cpuMs = () => {
  const u = typeof process.threadCpuUsage === 'function' ? process.threadCpuUsage() : process.cpuUsage();
  return (u.user + u.system) / 1000;
};
