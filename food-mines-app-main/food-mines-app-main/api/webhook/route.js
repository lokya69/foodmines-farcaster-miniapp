import { NextResponse } from 'next/server';

export async function POST(request) {
  try {
    const body = await request.json();
    console.log('Webhook received:', body);
    
    // Handle different webhook events
    switch (body.event) {
      case 'miniapp_added':
        console.log('User added Mini App:', body);
        // Store notification token if provided
        if (body.notificationDetails) {
          console.log('Notification token received:', body.notificationDetails.token);
          // TODO: Store token in database for user notifications
        }
        break;
        
      case 'miniapp_removed':
        console.log('User removed Mini App:', body);
        // Invalidate stored notification tokens
        break;
        
      case 'notifications_enabled':
        console.log('Notifications enabled:', body);
        if (body.notificationDetails) {
          console.log('New notification token:', body.notificationDetails.token);
          // TODO: Store new notification token
        }
        break;
        
      case 'notifications_disabled':
        console.log('Notifications disabled:', body);
        // Invalidate stored notification tokens
        break;
        
      default:
        console.log('Unknown webhook event:', body.event);
    }
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Webhook error:', error);
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({ message: 'Food Mines webhook endpoint is active' });
}
