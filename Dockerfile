# Use Node with Corepack (Yarn) as the base image
FROM node:22-alpine

# Set the working directory in the container
WORKDIR /app

# Copy the current directory contents into the container at /app
COPY package*.json ./

RUN corepack enable && yarn install --frozen-lockfile

# Expose the port on which the API will listen
EXPOSE 3055

# Run the server when the container launches
CMD ["node", "dist/server.js"]
