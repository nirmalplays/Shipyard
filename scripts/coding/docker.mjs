// Docker: Dockerfile lines, commands and concepts.
import { M, T } from '../coding-bank.mjs';
export const sheet = 'docker';
export const meta = { title: 'Docker', blurb: 'Images, containers, Dockerfiles, volumes, networks and Compose.', skill_topic: 'docker', sort: 32 };

export const problems = [
  T('dk-build', 'Images', 'Build an image', 'easy', 'Type the command that builds an image from the Dockerfile in the current folder and tags it shipyard-api:1.0.', ['docker build -t shipyard-api:1.0 .', 'docker build --tag shipyard-api:1.0 .'], 'The final . is the build context sent to Docker.'),
  T('dk-run-port', 'Containers', 'Run with a port', 'easy', 'Type the command that runs shipyard-api:1.0 in the background and maps port 8080 on your machine to port 3000 in the container.', ['docker run -d -p 8080:3000 shipyard-api:1.0', 'docker run -p 8080:3000 -d shipyard-api:1.0', 'docker run --detach -p 8080:3000 shipyard-api:1.0', 'docker run -d --publish 8080:3000 shipyard-api:1.0'], 'host:container. -d runs it detached.', { must_do: true }),
  T('dk-ps', 'Containers', 'List containers', 'easy', 'Type the command that lists running containers.', ['docker ps', 'docker container ls'], 'Add -a to include stopped ones.'),
  T('dk-logs-f', 'Containers', 'Follow logs', 'easy', 'Type the command that follows the logs of the container named api.', ['docker logs -f api', 'docker logs --follow api'], ''),
  T('dk-exec', 'Containers', 'Open a shell inside', 'medium', 'Type the command that opens an interactive sh shell inside the running container api.', ['docker exec -it api sh', 'docker exec -it api /bin/sh'], ''),
  T('dk-stop-rm', 'Containers', 'Stop a container', 'easy', 'Type the command that stops the container api gracefully.', ['docker stop api'], '`docker rm api` then removes it.'),
  T('dk-env', 'Containers', 'Pass an environment variable', 'medium', 'Type the command that runs shipyard-api:1.0 in the background with NODE_ENV set to production.', ['docker run -d -e NODE_ENV=production shipyard-api:1.0', 'docker run -e NODE_ENV=production -d shipyard-api:1.0', 'docker run -d --env NODE_ENV=production shipyard-api:1.0'], 'For many variables use --env-file .env. Never bake secrets into the image.'),
  T('dk-volume', 'Storage', 'Keep data between runs', 'medium', 'Type the command that runs postgres:16 in the background with a named volume pgdata mounted at /var/lib/postgresql/data.', ['docker run -d -v pgdata:/var/lib/postgresql/data postgres:16', 'docker run -v pgdata:/var/lib/postgresql/data -d postgres:16', 'docker run -d --mount source=pgdata,target=/var/lib/postgresql/data postgres:16'], 'Without a volume, the database is lost when the container is removed.'),
  T('dk-from', 'Dockerfile', 'Base image line', 'easy', 'Write the Dockerfile line that starts from the official Node 20 Alpine image.', ['FROM node:20-alpine'], ''),
  T('dk-workdir', 'Dockerfile', 'Set the working folder', 'easy', 'Write the Dockerfile line that makes /app the working directory for the following instructions.', ['WORKDIR /app'], ''),
  T('dk-copy-pkg', 'Dockerfile', 'Copy dependency files first', 'medium', 'For good layer caching, the first COPY should bring in only package.json and package-lock.json. Write that line (destination: the current working directory).', ['COPY package.json package-lock.json ./', 'COPY package*.json ./', 'COPY package.json package-lock.json .', 'COPY package*.json .'], 'Dependencies are installed before copying the source, so editing code does not re-run npm install.'),
  T('dk-cmd', 'Dockerfile', 'Start command', 'medium', 'Write the Dockerfile line, in exec (JSON array) form, that runs node server.js when the container starts.', ['CMD ["node", "server.js"]', 'CMD ["node","server.js"]'], 'Exec form runs node as PID 1 directly so it receives stop signals.'),
  T('dk-expose', 'Dockerfile', 'Document the port', 'easy', 'Write the Dockerfile line that documents that the app listens on port 3000.', ['EXPOSE 3000'], 'EXPOSE is documentation; you still publish ports with -p.'),
  T('dk-compose-up', 'Compose', 'Start the stack', 'easy', 'Type the command that starts every service in compose.yaml in the background (Compose v2).', ['docker compose up -d', 'docker compose up --detach'], ''),
  T('dk-compose-down', 'Compose', 'Stop the stack', 'easy', 'Type the command that stops and removes the Compose stack\'s containers and networks.', ['docker compose down'], 'Add -v to remove named volumes too (deletes data).'),
  T('dk-prune', 'Images', 'Clean up', 'medium', 'Type the command that removes all stopped containers, unused networks, dangling images and build cache.', ['docker system prune'], 'Add -a to remove every unused image, not just dangling ones.'),

  M('dk-q-image-container', 'Basics', 'Image vs container', 'easy', 'What is the difference between an image and a container?',
    ['An image is a read-only template; a container is a running (or stopped) instance of it', 'They are the same', 'A container is a saved image file', 'Images run, containers do not'], 0, '', { must_do: true }),
  M('dk-q-vm', 'Basics', 'Containers vs VMs', 'easy', 'Why do containers usually start faster than virtual machines?',
    ['They share the host kernel instead of booting a whole operating system', 'They have no files', 'They run in the cloud only', 'They skip the CPU'], 0, ''),
  M('dk-q-layers', 'Dockerfile', 'Layer caching', 'medium', 'Why copy package.json and run npm install before copying the rest of the source?',
    ['So the slow install layer is reused when only source code changes', 'Docker requires that order', 'It makes the image smaller only', 'It avoids security warnings'], 0, 'Each instruction is a cached layer; a change invalidates that layer and everything after it.'),
  M('dk-q-multistage', 'Dockerfile', 'Multi-stage builds', 'medium', 'What is a multi-stage build for?',
    ['Building in one stage with all tools, then copying only the output into a small final image', 'Running several containers at once', 'Building for many CPUs', 'Splitting an image into parts for upload'], 0, ''),
  M('dk-q-dockerignore', 'Dockerfile', '.dockerignore', 'easy', 'What should usually go in .dockerignore for a Node app?',
    ['node_modules, .git and .env files', 'package.json', 'Dockerfile only', 'Nothing'], 0, 'It keeps the build context small and keeps secrets out of the image.'),
  M('dk-q-localhost', 'Networking', 'localhost inside a container', 'medium', 'Your API container connects to "localhost:5432" for Postgres running in another Compose service called db. Why does it fail?',
    ['localhost is the API container itself; use the service name db as the host', 'Postgres cannot run in Docker', 'Port 5432 is blocked by Docker', 'Compose does not support databases'], 0, 'Compose puts services on a shared network where each service name resolves to its container.', { must_do: true }),
  M('dk-q-volume-bind', 'Storage', 'Volumes vs bind mounts', 'medium', 'When do you use a bind mount (./src:/app/src) instead of a named volume?',
    ['In development, to see code edits inside the container immediately', 'For production database data', 'Never', 'Only on Windows'], 0, 'Named volumes are managed by Docker and suit persistent data like databases.'),
  M('dk-q-root', 'Security', 'Running as root', 'medium', 'Why add a `USER node` (non-root) line to a Dockerfile?',
    ['If the app is compromised, the attacker does not get root inside the container', 'Root containers cannot open ports', 'It makes builds faster', 'Docker requires it'], 0, ''),
  M('dk-q-cmd-entrypoint', 'Dockerfile', 'CMD vs ENTRYPOINT', 'hard', 'With `ENTRYPOINT ["node"]` and `CMD ["server.js"]`, what does `docker run img worker.js` run?',
    ['node worker.js', 'node server.js', 'worker.js', 'node server.js worker.js'], 0, 'Arguments after the image replace CMD; ENTRYPOINT stays.'),
];
