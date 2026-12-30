import os,sys,fcntl,subprocess
with open('/tmp/blood-apps-comparison.lock','a') as lock:
    fcntl.flock(lock,fcntl.LOCK_EX)
    print('Acquired lock, load averages',os.getloadavg(),flush=True)
    raise SystemExit(subprocess.call(sys.argv[1:]))
