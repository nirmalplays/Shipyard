// Operating systems.
import { M, T } from '../coding-bank.mjs';
export const sheet = 'os';
export const meta = { title: 'Operating Systems', blurb: 'Processes, threads, scheduling, memory, deadlocks and concurrency.', skill_topic: 'os', sort: 41 };

export const problems = [
  M('os-q-process-thread', 'Processes', 'Process vs thread', 'easy', 'What is the key difference between a process and a thread?',
    ['Threads in a process share its memory; processes have separate memory', 'Threads cannot run in parallel', 'Processes are always faster', 'There is no difference'], 0, '', { must_do: true }),
  M('os-q-deadlock', 'Concurrency', 'Deadlock conditions', 'medium', 'Which is NOT one of the four conditions needed for a deadlock?',
    ['Preemption (resources can be taken away)', 'Mutual exclusion', 'Hold and wait', 'Circular wait'], 0, 'The fourth condition is NO preemption. Breaking any one condition prevents deadlock.'),
  M('os-q-race', 'Concurrency', 'Race conditions', 'easy', 'Two threads run `count = count + 1` a thousand times each, and the total is less than 2000. Why?',
    ['Read-modify-write is not atomic, so updates overwrite each other', 'Threads skip loop iterations', 'Integers overflow at 1000', 'The CPU is too slow'], 0, 'Use a lock or an atomic increment.'),
  M('os-q-mutex-semaphore', 'Concurrency', 'Mutex vs semaphore', 'medium', 'How does a counting semaphore differ from a mutex?',
    ['A semaphore lets up to N holders in at once; a mutex allows exactly one', 'A mutex allows N holders', 'Semaphores only work across machines', 'They are identical'], 0, ''),
  M('os-q-virtual-memory', 'Memory', 'Virtual memory', 'medium', 'What does virtual memory give each process?',
    ['Its own address space, mapped to physical memory (and disk) by the OS', 'Unlimited RAM', 'Faster disk access', 'Direct access to other processes\' memory'], 0, ''),
  M('os-q-page-fault', 'Memory', 'Page faults', 'medium', 'A page fault happens when:',
    ['A process touches a page that is not currently in physical memory', 'The disk is full', 'A program has a syntax error', 'Two threads lock the same mutex'], 0, ''),
  M('os-q-thrashing', 'Memory', 'Thrashing', 'hard', 'What is thrashing?',
    ['The system spends most of its time swapping pages in and out instead of doing work', 'A CPU overheating', 'A process crashing repeatedly', 'Disk defragmentation'], 0, ''),
  M('os-q-context-switch', 'Scheduling', 'Context switches', 'medium', 'What is saved during a context switch?',
    ['The running thread\'s registers, program counter and stack pointer', 'The whole hard disk', 'Only open files', 'Nothing'], 0, 'That is why very frequent switches cost performance.'),
  M('os-q-round-robin', 'Scheduling', 'Round robin', 'easy', 'In round-robin scheduling, each process:',
    ['Gets a fixed time slice in turn', 'Runs until it finishes', 'Runs in order of size', 'Runs only when idle'], 0, ''),
  M('os-q-starvation', 'Scheduling', 'Starvation', 'medium', 'With strict priority scheduling, low-priority jobs may never run. What is the common fix?',
    ['Aging: slowly raise the priority of jobs that wait long', 'Remove priorities', 'Run them first always', 'Add more RAM'], 0, ''),
  M('os-q-kernel-user', 'Basics', 'Kernel mode', 'medium', 'Why can a normal program not write directly to the disk hardware?',
    ['It runs in user mode; hardware access goes through system calls to the kernel', 'Disks are read-only', 'Only Python can write files', 'The CPU forbids writing'], 0, ''),
  T('os-t-fork', 'Processes', 'Create a process', 'medium', 'On Unix, which system call creates a new process as a copy of the current one?', ['fork', 'fork()'], 'exec then replaces the copy\'s program with a new one.'),
];
