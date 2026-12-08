FROM public.ecr.aws/lambda/nodejs:20

WORKDIR ${LAMBDA_TASK_ROOT}

COPY package.json ./
COPY scripts/ ./scripts/
RUN npm install --omit=dev --no-audit

COPY src/ ./src/

CMD [ "src/handlers/catalog.handler" ]
