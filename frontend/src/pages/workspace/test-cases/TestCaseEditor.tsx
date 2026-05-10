/**
 * Test Case Editor — Tiptap-powered inline editor for test cases
 */

import { useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { X, Save, Plus, Trash2, GripVertical } from 'lucide-react';
import type { TestCase, TestStep, TestCasePriority, TestCaseType } from '@/types/test-case.types';

interface TestCaseEditorProps {
  testCase: TestCase;
  onSave: (updates: Partial<TestCase>) => void;
  onCancel: () => void;
  isMutating: boolean;
}

export function TestCaseEditor({ testCase, onSave, onCancel, isMutating }: TestCaseEditorProps) {
  const [title, setTitle] = useState(testCase.title);
  const [module, setModule] = useState(testCase.module || '');
  const [priority, setPriority] = useState<TestCasePriority>(testCase.priority);
  const [tags, setTags] = useState((testCase.tags ?? []).join(', '));
  const [steps, setSteps] = useState<TestStep[]>(testCase.steps ?? []);

  const editor = useEditor({
    extensions: [StarterKit],
    content: '',
    immediatelyRender: false,
  });

  const handleSave = () => {
    onSave({
      title,
      module,
      priority,
      tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
      steps,
    });
  };

  const handleAddStep = () => {
    const newStep: TestStep = {
      stepNumber: Math.max(0, ...steps.map((s) => s.stepNumber)) + 1,
      action: '',
      inputData: '',
      expectedResult: '',
      preconditions: '',
    };
    setSteps([...steps, newStep]);
  };

  const handleDeleteStep = (stepNumber: number) => {
    setSteps(steps.filter((s) => s.stepNumber !== stepNumber));
  };

  const handleStepChange = (stepNumber: number, field: keyof TestStep, value: string) => {
    setSteps(
      steps.map((s) => (s.stepNumber === stepNumber ? { ...s, [field]: value } : s))
    );
  };

  return (
    <Card className="border-border bg-card">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
        <CardTitle className="text-lg">Edit Test Case</CardTitle>
        <Button variant="ghost" size="icon" onClick={onCancel} aria-label="Close editor">
          <X className="h-4 w-4" />
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Title */}
        <div>
          <label className="text-sm font-medium">Title</label>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Test case title"
            className="mt-1"
          />
        </div>

        {/* Module & Priority */}
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="text-sm font-medium">Module</label>
            <Input
              value={module}
              onChange={(e) => setModule(e.target.value)}
              placeholder="Module name"
              className="mt-1"
            />
          </div>
          <div>
            <label className="text-sm font-medium">Priority</label>
            <Select value={priority} onValueChange={(v) => setPriority(v as TestCasePriority)}>
              <SelectTrigger className="mt-1 h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="high">High</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="low">Low</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Tags */}
        <div>
          <label className="text-sm font-medium">Tags (comma-separated)</label>
          <Input
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="e.g., smoke, regression, ui"
            className="mt-1"
          />
        </div>

        {/* Steps */}
        <div>
          <div className="mb-3 flex items-center justify-between">
            <label className="text-sm font-medium">Test Steps</label>
            <Button size="sm" variant="outline" onClick={handleAddStep} disabled={isMutating}>
              <Plus className="mr-1.5 h-4 w-4" /> Add Step
            </Button>
          </div>

          <div className="space-y-3">
            {steps.length === 0 ? (
              <p className="text-sm text-muted-foreground">No steps yet. Click "Add Step" to begin.</p>
            ) : (
              steps.map((step) => (
                <div key={step.stepNumber} className="rounded-lg border bg-background p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <GripVertical className="h-4 w-4 text-muted-foreground" />
                    <span className="font-mono text-sm font-medium">Step {step.stepNumber}</span>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="ml-auto h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                      onClick={() => handleDeleteStep(step.stepNumber)}
                      disabled={isMutating}
                      aria-label="Delete step"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-muted-foreground">Action</label>
                    <Input
                      value={step.action}
                      onChange={(e) => handleStepChange(step.stepNumber, 'action', e.target.value)}
                      placeholder="What the user does"
                      className="mt-1 h-8 text-sm"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-medium text-muted-foreground">Input Data</label>
                    <Input
                      value={step.inputData || ''}
                      onChange={(e) => handleStepChange(step.stepNumber, 'inputData', e.target.value)}
                      placeholder="Input/parameters (if any)"
                      className="mt-1 h-8 text-sm"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-medium text-muted-foreground">Expected Result</label>
                    <Input
                      value={step.expectedResult}
                      onChange={(e) => handleStepChange(step.stepNumber, 'expectedResult', e.target.value)}
                      placeholder="What should happen"
                      className="mt-1 h-8 text-sm"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-medium text-muted-foreground">Preconditions</label>
                    <Input
                      value={step.preconditions || ''}
                      onChange={(e) => handleStepChange(step.stepNumber, 'preconditions', e.target.value)}
                      placeholder="Prerequisites (optional)"
                      className="mt-1 h-8 text-sm"
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Save/Cancel */}
        <div className="flex gap-2 border-t pt-4">
          <Button
            variant="default"
            disabled={isMutating}
            onClick={handleSave}
          >
            <Save className="mr-1.5 h-4 w-4" /> Save Changes
          </Button>
          <Button variant="outline" disabled={isMutating} onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
