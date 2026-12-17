"""Check the tracked source tree for accidental local artifacts and secrets."""
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FORBIDDEN_DIRS = {'.git', 'dist', 'preview', 'oap-sdk', '__pycache__', '.font-cache', '.wrangler'}
FORBIDDEN_EXTENSIONS = {'.pem', '.key', '.p12', '.pfx', '.log', '.tgz', '.mgu'}
PATTERNS = {
    'private key': re.compile(r'-----BEGIN (?:RSA |OPENSSH |EC |DSA )?PRIVATE KEY-----'),
    'GitHub token': re.compile(r'\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b'),
    'local user path': re.compile(r'[A-Za-z]:[/\\]Users[/\\][A-Za-z0-9_.-]+[/\\]', re.I),
    'potential VIN': re.compile(r'\b(?:WBA|WBS|5UX|5YM|WBY)[A-HJ-NPR-Z0-9]{14}\b'),
}


def tracked_paths():
    if (ROOT / '.git').exists():
        out = subprocess.check_output(['git', 'ls-files', '-z'], cwd=ROOT)
        return [Path(name) for name in out.decode('utf-8').split('\0') if name]
    return [path.relative_to(ROOT) for path in ROOT.rglob('*') if path.is_file()]


def main():
    findings = []
    paths = tracked_paths()
    for relative in paths:
        if (set(relative.parts) & FORBIDDEN_DIRS or relative.suffix.lower() in FORBIDDEN_EXTENSIONS
                or relative.name == '.env' or relative.name.startswith(('.env.', 'id_rsa', 'id_ed25519'))):
            findings.append((relative, 'local artifact or credential filename'))
            continue
        content = (ROOT / relative).read_bytes()
        if b'\0' in content:
            continue
        for line in content.decode('utf-8', errors='replace').splitlines():
            for description, pattern in PATTERNS.items():
                # Very long embedded font/art strings can resemble random VINs.
                if description == 'potential VIN' and len(line) > 512:
                    continue
                if pattern.search(line):
                    findings.append((relative, description))
    for path, description in sorted(set(findings)):
        print(f'{path}: {description}')
    if findings:
        raise SystemExit('Privacy check requires review of the listed files.')
    print(f'Privacy check passed for {len(paths)} source files.')


if __name__ == '__main__':
    main()
