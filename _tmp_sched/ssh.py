import sys
import paramiko

HOST = "43.136.73.123"
USER = "root"
PASSWORD = "Zyf13542369927"

def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else "echo ok"
    timeout = int(sys.argv[2]) if len(sys.argv) > 2 else 120
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(HOST, username=USER, password=PASSWORD, timeout=20, look_for_keys=False, allow_agent=False)
    stdin, stdout, stderr = client.exec_command(cmd, timeout=timeout)
    out = stdout.read().decode("utf-8", errors="replace")
    err = stderr.read().decode("utf-8", errors="replace")
    code = stdout.channel.recv_exit_status()
    sys.stdout.write(out)
    if err:
        sys.stderr.write(err)
    client.close()
    sys.exit(code)

if __name__ == "__main__":
    main()
