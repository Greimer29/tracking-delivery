FROM node:20-alpine
WORKDIR /app
COPY integrator/package*.json ./
RUN npm install
COPY integrator/src ./src
CMD ["npm", "run", "start"]
