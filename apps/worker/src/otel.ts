import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { Resource } from '@opentelemetry/resources';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { SemanticResourceAttributes } from '@opentelemetry/semantic-conventions';

let sdk: NodeSDK | null = null;

export async function startOpenTelemetry() {
    if (sdk) return sdk;
    const serviceName = process.env.OTEL_SERVICE_NAME || 'worker-service';
    const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT || 'http://localhost:4318';
    sdk = new NodeSDK({
        resource: new Resource({
            [SemanticResourceAttributes.SERVICE_NAME]: serviceName,
            [SemanticResourceAttributes.DEPLOYMENT_ENVIRONMENT]: process.env.NODE_ENV || 'development',
        }),
        traceExporter: new OTLPTraceExporter({ url: `${endpoint}/v1/traces` }),
        instrumentations: [getNodeAutoInstrumentations() as any],
    });
    await sdk.start();
    return sdk;
}

export async function shutdownOpenTelemetry() {
    if (sdk) {
        await sdk.shutdown();
        sdk = null;
    }
}

