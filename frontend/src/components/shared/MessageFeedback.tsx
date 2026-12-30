import React, { useId, useState } from 'react';
import { ThumbsUp, ThumbsDown, Check, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSubmitFeedback } from '@/hooks/useChatMutations';
import { cn } from '@/utils/cn';
import { toast } from 'sonner';

interface MessageFeedbackProps {
  messageId: string;
  existingRating?: 'positive' | 'negative' | null;
  existingComment?: string | null;
}

export const MessageFeedback: React.FC<MessageFeedbackProps> = ({
  messageId,
  existingRating,
  existingComment,
}) => {
  const [rating, setRating] = useState<'positive' | 'negative' | null>(existingRating || null);
  const [comment, setComment] = useState(existingComment || '');
  const [showCommentBox, setShowCommentBox] = useState(false);
  const [submitted, setSubmitted] = useState(!!existingRating);
  const commentId = useId();
  const feedbackMutation = useSubmitFeedback();

  const handleRating = (newRating: 'positive' | 'negative') => {
    if (submitted) return;
    setRating(newRating);
    if (newRating === 'negative') {
      setShowCommentBox(true);
    } else {
      submitFeedback(newRating, '');
    }
  };

  const submitFeedback = (newRating: 'positive' | 'negative', newComment: string) => {
    feedbackMutation.mutate(
      { messageId, rating: newRating, comment: newComment },
      {
        onSuccess: () => {
          setSubmitted(true);
          setShowCommentBox(false);
          toast.success('Thank you for your feedback!');
        },
        onError: () => {
          toast.error('Failed to submit feedback');
        },
      },
    );
  };

  if (submitted) {
    return (
      <div className="flex items-center gap-2 mt-2 px-1 text-xs font-medium text-muted-foreground animate-in fade-in slide-in-from-top-1 duration-300">
        <Check className="h-3 w-3 text-green-500" />
        Feedback submitted. Thanks!
        {rating === 'positive' ? (
          <ThumbsUp className="h-3 w-3 ml-1 fill-green-500/20 text-green-500" />
        ) : (
          <ThumbsDown className="h-3 w-3 ml-1 fill-red-500/20 text-red-500" />
        )}
      </div>
    );
  }

  return (
    <div className="group/feedback mt-2 flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <span className="text-xs text-muted-foreground font-medium">Was this helpful?</span>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Helpful"
            onClick={() => handleRating('positive')}
            className={cn(
              "h-7 w-7 rounded-full transition-all",
              rating === 'positive' ? "bg-green-500/10 text-green-500" : "hover:bg-green-500/10 hover:text-green-500 text-muted-foreground"
            )}
            disabled={feedbackMutation.isPending}
          >
            <ThumbsUp className={cn("h-3.5 w-3.5", rating === 'positive' && "fill-current")} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Not helpful"
            aria-expanded={showCommentBox}
            onClick={() => handleRating('negative')}
            className={cn(
              "h-7 w-7 rounded-full transition-all",
              rating === 'negative' ? "bg-red-500/10 text-red-500" : "hover:bg-red-500/10 hover:text-red-500 text-muted-foreground"
            )}
            disabled={feedbackMutation.isPending}
          >
            <ThumbsDown className={cn("h-3.5 w-3.5", rating === 'negative' && "fill-current")} />
          </Button>
        </div>
      </div>

      {showCommentBox && (
        <div className="flex flex-col gap-2 p-3 rounded-lg bg-muted/50 border border-border/50 max-w-sm animate-in zoom-in-95 duration-200">
          <label htmlFor={commentId} className="text-xs font-semibold">What could be improved?</label>
          <textarea
            id={commentId}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            className="w-full bg-background/50 border border-input rounded p-2 text-xs focus-visible:outline-2 focus-visible:outline-ring resize-none min-h-[60px]"
            maxLength={200}
          />
          <div className="flex justify-end gap-2">
            <Button 
              variant="ghost" 
              size="sm" 
              className="h-7 text-xs" 
              onClick={() => setShowCommentBox(false)}
            >
              Cancel
            </Button>
            <Button 
              size="sm" 
              className="h-7 text-xs gap-1.5" 
              onClick={() => submitFeedback('negative', comment)}
              disabled={feedbackMutation.isPending}
            >
              <Send className="h-3 w-3" />
              Submit
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
