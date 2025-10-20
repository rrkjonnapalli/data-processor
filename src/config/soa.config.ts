export default {
	main: {
		url: 'mongodb://localhost:27017',
		user: 'admin',
		password: 'password'
	},
	endpoints: {
		tracking_events: '/tracking_events',
		eta_update: '/shipmentStatus/update',
		shipment_segment_updates: '/shipment/segment/updates',
		tender_response: '/tender/acknowledgement',
		accessorial_charge: '/shipment/accessioral/charge',
		get_segment: '/shipment/segment/v2'
	}
};
