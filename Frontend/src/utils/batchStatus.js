export function getStatusStyle(status) {
  // Mapping of 7 statuses: pending, milling, hashed, on_chain, in_transit, delivered, rejected
  
  switch (status) {
    case 'pending':
    case 'milling':
    case 'hashed':
      // keluarga jp-action (orange)
      return {
        bg: 'bg-jp-action/10',
        text: 'text-jp-action',
        border: 'border-jp-action/20',
        dot: 'bg-jp-action'
      };
    
    case 'on_chain':
    case 'in_transit':
    case 'delivered':
      // keluarga jp-primary (green)
      return {
        bg: 'bg-jp-primary/10',
        text: 'text-jp-primary',
        border: 'border-jp-primary/20',
        dot: 'bg-jp-primary'
      };

    case 'rejected':
      // red family
      return {
        bg: 'bg-red-50',
        text: 'text-red-600',
        border: 'border-red-200',
        dot: 'bg-red-500'
      };

    default:
      return {
        bg: 'bg-gray-50',
        text: 'text-gray-600',
        border: 'border-gray-200',
        dot: 'bg-gray-400'
      };
  }
}
