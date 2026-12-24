import negotiate from '@fastify/accept-negotiator';
import { Errors, ValidationError } from '../utils/errors.js';
import formatResponse from '../utils/formatResponse.js';

const signatures = new Map([
    ['image/jpeg', Buffer.from('ffd8ff', 'hex')],
    ['image/png', Buffer.from('89504e470d0a1a0a', 'hex')]
]);

export function isImageUpload(req) {
    const schema = req.routeOptions.schema;
    return req.method === 'POST' && schema?.['x-collection'] === 'images' &&
        schema.body?.content?.['multipart/form-data']?.schema?.properties?.file?.format === 'binary';
}

export async function parseImageUpload(req, body) {
    if (!isImageUpload(req)) {
        throw new Errors('unsupported_media_type', {}, { statusCode: 415 });
    }

    // Fastify enforces its configured body limit before passing the buffer here.
    let form;
    try {
        const headers = { 'content-type': req.headers['content-type'] };
        form = await new Response(body, { headers }).formData();
    } catch {
        throw new ValidationError({}, { message: 'Invalid multipart form' });
    }

    const files = form.getAll('file');
    const file = files[0];
    const altText = form.get('altText');
    if (files.length !== 1 || !(file instanceof File) || !file.size ||
        (altText !== null && typeof altText !== 'string')) {
        throw new ValidationError({}, { message: 'Expected one image file and optional altText' });
    }
    const signature = signatures.get(file.type);
    if (!signature) {
        throw new Errors('unsupported_media_type', {}, { statusCode: 415, message: 'Expected JPEG or PNG' });
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    if (!bytes.subarray(0, signature.length).equals(signature)) {
        throw new ValidationError({}, { message: 'Image data does not match its content type' });
    }

    req.imageContentType = file.type;
    // The adapters store JSON documents. Only metadata is exposed by the Image schema.
    const data = { file: bytes.toString('base64') };
    if (altText !== null) data.altText = altText;
    return data;
}

export function isImageDownload(req, image) {
    const schema = req.routeOptions.schema;
    return schema['x-collection'] === 'images' && req.params?.imageId && image?.file &&
        signatures.has(image.contentType) &&
        schema.response?.[200]?.content?.[image.contentType]?.schema?.format === 'binary';
}

export function sendImage(image, req, res) {
    res.header('Vary', 'Accept');
    const type = negotiate(req.headers.accept ?? '*/*', [
        image.contentType, 'image/*', 'application/json', 'application/*', '*/*'
    ]);
    if (!type) {
        return res.code(406).send({ message: 'Requested representation is unavailable' });
    }
    if (type.startsWith('application/')) return formatResponse(image, req, res);
    return res.type(image.contentType).send(Buffer.from(image.file, 'base64'));
}
