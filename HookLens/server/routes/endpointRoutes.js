const router = require('express').Router();
const endpoint = require('../controllers/endpointController');
const webhook = require('../controllers/webhookController');

router.post('/', endpoint.createEndpoint);
router.get('/', endpoint.getAllEndpoints);
router.patch('/:endpointId', endpoint.updateEndpoint);
router.delete('/:endpointId', endpoint.deleteEndpoint);
router.get('/:endpointId/requests', webhook.getWebhookRequests);
router.get('/:endpointId/requests/:requestId', webhook.getWebhookRequestById);
router.delete('/:endpointId/requests/:requestId', webhook.deleteRequests);
router.delete('/:endpointId/requests', webhook.deleteRequests);

module.exports = router;
